import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
import { identificarCorrida, abrirCorrida, cerrarCorrida, HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { conRespaldo, llamarModelo, ErrorIA } from "../_shared/ia.mjs";
import {
  TRABAJADOR, PESTANA, TERMINOS, DIAS_VIGENCIA, SITIOS_NAVENT, proveedores, claveOferta, urlListaLinkedin, urlDetalleLinkedin,
  leerListaLinkedin, leerDetalleLinkedin, cuerpoBusquedaNavent, ofertaNavent, textoFichaNavent, descartePorTitulo,
  descartePorRequisitos, mensajesIA, leerVeredicto, fila, combinarFilas, asuntoMail, cuerpoMail, mailCrudo, tiene,
  SCOPE_MAIL, urlPermisoMail, leerParametros, mailValido, OIDC, oidcValido, ofertasRecibidas,
} from "./logic.mjs";

// Lo corre la GitHub Action radar-debi (token OIDC en x-github-oidc), que busca en los portales y manda acá las ofertas
// ya abiertas: desde los servidores de Supabase, Bumeran y LinkedIn no responden. También lo corre pg_cron dos veces por
// día (con el secreto de Vault) o el botón [correr] del panel (con la sesión): ahí busca por su cuenta como pueda.
// Escribe en la planilla de Debi con la conexión de Google de la dueña (la planilla es suya) y le manda el mail
// desde su Gmail. Lo que revisó queda en radar_debi_vistas para no volver a evaluarlo.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": `authorization, x-client-info, apikey, content-type, ${HEADER_SECRETO}`,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = Deno.env.toObject();
const NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const TIEMPO_MS = 115_000; // la función tiene un tope de tiempo: lo que no entra queda para la próxima vuelta
const dormir = (ms: number) => new Promise(r => setTimeout(r, ms));
const hoyAR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

async function tokenGoogle(admin: any, cuenta: any): Promise<string> {
  if (cuenta.access_token && cuenta.expires_at && Date.parse(cuenta.expires_at) - 60_000 > Date.now()) return cuenta.access_token;
  if (!cuenta.refresh_token) throw new Error("La conexión con Google venció: volvé a conectar Google en la app.");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: cuenta.refresh_token, grant_type: "refresh_token" }),
  });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.access_token) throw new Error("Google no renovó la conexión: volvé a conectar Google en la app.");
  await admin.from("oauth_accounts").update({ access_token: t.access_token, expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString() }).eq("id", cuenta.id);
  return t.access_token;
}

async function google(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000) });
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`Google respondió ${r.status}: ${cuerpo?.error?.message ?? "sin detalle"}`);
  return cuerpo;
}

const rango = (r: string) => encodeURIComponent(`'${PESTANA}'!${r}`);

async function buscarLinkedin(estado: any) {
  const ofertas: any[] = [];
  for (const termino of TERMINOS) {
    if (estado.linkedinFrenado) break;
    try {
      const r = await fetch(urlListaLinkedin(termino), { headers: { "User-Agent": NAVEGADOR, "Accept-Language": "es-AR,es;q=0.9" }, signal: AbortSignal.timeout(15000) });
      if (r.status === 429 || r.status === 999) { estado.linkedinFrenado = true; break; }
      if (r.ok) ofertas.push(...leerListaLinkedin(await r.text()));
    } catch (e) { estado.errores.push(`LinkedIn «${termino}»: ${(e as Error).message}`); }
    await dormir(1200);
  }
  return ofertas;
}

async function buscarNavent(portal: "Bumeran" | "ZonaJobs", estado: any) {
  const sitio = SITIOS_NAVENT[portal];
  const listas = await Promise.all(TERMINOS.map(async termino => {
    try {
      const r = await fetch(`${sitio.host}/api/avisos/searchV2?pageSize=50&page=0&sort=RECIENTES`, {
        method: "POST",
        headers: { "x-site-id": sitio.id, "x-pre-session-token": crypto.randomUUID(), "Content-Type": "application/json", Origin: sitio.host, Referer: `${sitio.host}/empleos.html`, "User-Agent": NAVEGADOR },
        body: JSON.stringify(cuerpoBusquedaNavent(termino)),
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) { estado.errores.push(`${portal} «${termino}»: HTTP ${r.status}`); return []; }
      return ((await r.json())?.content ?? []).map((c: any) => ofertaNavent(c, portal));
    } catch (e) { estado.errores.push(`${portal} «${termino}»: ${(e as Error).message}`); return []; }
  }));
  return listas.flat();
}

// La descripción completa. null = no se pudo leer ahora (se reintenta en la próxima vuelta).
async function abrir(o: any, estado: any) {
  if (o.portal === "Linkedin") {
    if (estado.linkedinFrenado) return null;
    await dormir(3000 + Math.random() * 3000);
    const r = await fetch(urlDetalleLinkedin(o.id), { headers: { "User-Agent": NAVEGADOR, "Accept-Language": "es-AR,es;q=0.9" }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!r || r.status === 429 || r.status === 999) { estado.linkedinFrenado = true; return null; }
    return r.ok ? leerDetalleLinkedin(await r.text()) : null;
  }
  for (const sitio of [SITIOS_NAVENT[o.portal as "Bumeran" | "ZonaJobs"], ...Object.values(SITIOS_NAVENT)]) {
    const r = await fetch(`${sitio.host}/api/candidates/fichaAvisoNormalizada/${o.id}`, { headers: { "x-site-id": sitio.id, "User-Agent": NAVEGADOR }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (r?.ok) { const f = textoFichaNavent(await r.json().catch(() => null)); if (f) return f; }
  }
  return o.descripcion ? { descripcion: o.descripcion, cerrada: false } : null;
}

const llavesGitHub = createRemoteJWKSet(new URL(`${OIDC.emisor}/.well-known/jwks`));
async function deLaAction(admin: any, req: Request) {
  const token = req.headers.get("x-github-oidc");
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, llavesGitHub, { issuer: OIDC.emisor, audience: OIDC.audiencia });
    if (!oidcValido(payload)) return { error: "Este workflow no puede correr a BOOCA." };
  } catch { return { error: "Token de GitHub inválido." }; }
  const { data } = await admin.from("trabajadores").select("owner_id").eq("clave", TRABAJADOR).maybeSingle();
  return data?.owner_id ? { ownerId: data.owner_id, origen: "cron", anotar: true } : { error: "BOOCA no está configurado." };
}

// Lo que ya se revisó o ya está en la planilla: la Action no lo vuelve a abrir.
async function conocidas(admin: any, ownerId: string, token: string, planilla: string) {
  const [{ data: vistas, error }, hoja] = await Promise.all([
    admin.from("radar_debi_vistas").select("clave").eq("owner_id", ownerId),
    google(token, `https://sheets.googleapis.com/v4/spreadsheets/${planilla}/values/${rango("A2:G")}`),
  ]);
  if (error) throw new Error(`No se pudo leer lo ya revisado: ${error.message}`);
  const existentes: string[][] = hoja?.values ?? [];
  return { existentes, claves: new Set<string>([...(vistas ?? []).map((v: any) => v.clave), ...existentes.map(f => claveOferta(f?.[5]))]) };
}

async function correr(admin: any, ownerId: string, recibidas: any[] | null = null) {
  const inicio = Date.now();
  const hoy = hoyAR();
  const { data: config } = await admin.from("trabajadores").select("parametros").eq("clave", TRABAJADOR).maybeSingle();
  const p = leerParametros(config?.parametros);
  if (!p.planilla) throw new Error("Falta el id de la planilla en la configuración del trabajador (parametros.planilla).");
  const { data: cuenta } = await admin.from("oauth_accounts").select("*").eq("owner_id", ownerId).eq("provider", "google").maybeSingle();
  if (!cuenta) throw new Error("Google no está conectado.");
  const token = await tokenGoogle(admin, cuenta);
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${p.planilla}/values`;

  const desde = new Date(Date.now() - DIAS_VIGENCIA * 86_400_000).toISOString();
  const { existentes, claves: yaConocidas } = await conocidas(admin, ownerId, token, p.planilla);

  const estado = { linkedinFrenado: false, errores: [] as string[] };
  const encontradas = recibidas ?? (await Promise.all([buscarLinkedin(estado), buscarNavent("Bumeran", estado), buscarNavent("ZonaJobs", estado)])).flat();
  const limite = desde.slice(0, 10);
  const candidatas = new Map<string, any>();
  for (const o of encontradas) {
    const clave = claveOferta(o.link);
    if (yaConocidas.has(clave) || candidatas.has(clave) || (o.fecha && o.fecha < limite)) continue;
    candidatas.set(clave, o);
  }

  const provs = proveedores(env);
  if (!provs.length) throw new Error("No hay ninguna IA configurada (GROQ_API_KEY, OPENROUTER_API_KEY o GEMINI_API_KEY_BS67).");
  const nuevas: string[][] = [];
  const cuenta_ = { descartadas: 0, sin_detalle: 0, pendientes: 0, ia: 0 };
  let iaCaida: string | null = null;
  const guardar = (clave: string, o: any, v: any) => admin.from("radar_debi_vistas").upsert({
    owner_id: ownerId, clave, link: o.link, portal: o.portal, titulo: o.titulo, empresa: o.empresa,
    va: v.va, motivo: v.motivo, puesto: v.puesto ?? null, area: v.area ?? null, vista: new Date().toISOString(),
  }, { onConflict: "owner_id,clave" });

  for (const [clave, o] of candidatas) {
    if (Date.now() - inicio > TIEMPO_MS || cuenta_.ia >= p.max_ia_por_corrida || iaCaida) { cuenta_.pendientes++; continue; }
    const porTitulo = descartePorTitulo(o.titulo);
    if (porTitulo) { await guardar(clave, o, { va: false, motivo: porTitulo }); cuenta_.descartadas++; continue; }
    const detalle = o.detalle ?? (recibidas ? null : await abrir(o, estado));
    if (!detalle) { cuenta_.sin_detalle++; continue; }
    if (detalle.cerrada) { await guardar(clave, o, { va: false, motivo: "ya cerró" }); cuenta_.descartadas++; continue; }
    const porRequisitos = descartePorRequisitos(detalle.descripcion);
    if (porRequisitos) { await guardar(clave, o, { va: false, motivo: porRequisitos }); cuenta_.descartadas++; continue; }
    let v;
    cuenta_.ia++;
    // La IA gratis tiene un límite por minuto: si lo pasa se espera y se reintenta mientras quede tiempo.
    for (let intento = 0; ; intento++) {
      try {
        const { resultado } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: mensajesIA({ ...o, descripcion: detalle.descripcion }), temperature: 0.1, max_tokens: 600 }, { timeoutMs: 40000 }));
        v = leerVeredicto((resultado as any)?.content, o);
        break;
      } catch (e) {
        if (!(e instanceof ErrorIA)) throw e;
        if ((e as any).info?.limite === "minuto" && intento < 3 && Date.now() - inicio < TIEMPO_MS - 45_000) { await dormir(20_000); continue; }
        iaCaida = e.message;
        break;
      }
    }
    if (iaCaida) { cuenta_.pendientes++; continue; }
    if (!v) { cuenta_.pendientes++; continue; } // respuesta ilegible: se reintenta en la próxima vuelta
    await guardar(clave, o, v);
    if (v.va) nuevas.push(fila(o, v, hoy)); else cuenta_.descartadas++;
  }

  const { filas, viejas } = combinarFilas(existentes, nuevas, hoy);
  if (nuevas.length || viejas) {
    await google(token, `${base}/${rango(`A2:G${filas.length + 1}`)}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values: filas }) });
    await google(token, `${base}/${rango(`A${filas.length + 2}:G`)}:clear`, { method: "POST", body: "{}" });
  }

  // El mail lleva todo lo que entró a la planilla y todavía no se le contó (también lo de vueltas sin permiso).
  const link = `https://docs.google.com/spreadsheets/d/${p.planilla}/edit`;
  const { data: sinAvisar } = await admin.from("radar_debi_vistas").select("clave,link").eq("owner_id", ownerId).eq("va", true).is("avisada", null).gte("vista", desde);
  const enPlanilla = new Map(filas.map(f => [claveOferta(f[5]), f]));
  const paraMail = (sinAvisar ?? []).map((s: any) => enPlanilla.get(s.clave)).filter(Boolean) as string[][];
  let mail = "sin novedades";
  if (paraMail.length) {
    if (!mailValido(p.mail_para)) mail = "falta el mail de Debi en la configuración (parametros.mail_para)";
    else if (!tiene(cuenta.scopes, SCOPE_MAIL)) mail = "falta el permiso de Google para mandar mails";
    else {
      await google(token, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { method: "POST", body: JSON.stringify({ raw: mailCrudo({ para: p.mail_para, asunto: asuntoMail(paraMail.length), html: cuerpoMail(paraMail, link) }) }) });
      await admin.from("radar_debi_vistas").update({ avisada: new Date().toISOString() }).eq("owner_id", ownerId).in("clave", paraMail.map(f => claveOferta(f[5])));
      mail = `enviado con ${paraMail.length}`;
    }
  }

  return {
    cantidad: nuevas.length,
    payload: {
      nuevas: nuevas.map(f => `${f[1]} · ${f[2]} (${f[4]})`),
      busco: recibidas ? "GitHub" : "Supabase",
      encontradas: encontradas.length,
      revisar: candidatas.size,
      ...cuenta_,
      borradas_por_viejas: viejas,
      en_planilla: filas.length,
      mail,
      falta_permiso_mail: !tiene(cuenta.scopes, SCOPE_MAIL),
      linkedin_frenado: estado.linkedinFrenado,
      ia_caida: iaCaida,
      errores: estado.errores.slice(0, 10),
      planilla: link,
    },
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  let quien: any;
  const body = await req.json().catch(() => ({}));
  try {
    quien = await deLaAction(admin, req) ?? await identificarCorrida({ admin, req, clave: TRABAJADOR, body });
  } catch (e: any) {
    return json({ error: e?.message ?? String(e) }, e?.status ?? 500);
  }
  if (quien.error) return json({ error: quien.error }, 401);

  // La Action pregunta qué ya se conoce antes de abrir avisos.
  if (body?.accion === "conocidas") {
    if (quien.origen !== "cron") return json({ error: "Esto lo pide la búsqueda automática." }, 400);
    try {
      const { data: config } = await admin.from("trabajadores").select("parametros").eq("clave", TRABAJADOR).maybeSingle();
      const p = leerParametros(config?.parametros);
      const { data: cuenta } = await admin.from("oauth_accounts").select("*").eq("owner_id", quien.ownerId).eq("provider", "google").maybeSingle();
      if (!cuenta || !p.planilla) return json({ error: "Falta Google o la planilla." }, 503);
      const { claves } = await conocidas(admin, quien.ownerId, await tokenGoogle(admin, cuenta), p.planilla);
      return json({ claves: [...claves] });
    } catch (e) { return json({ error: (e as Error).message }, 502); }
  }
  const recibidas = quien.origen === "cron" ? ofertasRecibidas(body?.ofertas) : null;

  // Botón del panel: abre Google para sumar el permiso de mandar mails.
  if (body?.accion === "permiso_mail") {
    if (quien.origen === "cron") return json({ error: "Esto se pide desde la app." }, 400);
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "Falta GOOGLE_CLIENT_ID en los secrets." }, 500);
    const state = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
    const { error } = await admin.from("oauth_states").insert({ state, owner_id: quien.ownerId, provider: "google" });
    if (error) return json({ error: `No se pudo preparar el permiso: ${error.message}` }, 500);
    return json({ url: urlPermisoMail({ clientId: env.GOOGLE_CLIENT_ID, redirectUri: `${env.SUPABASE_URL}/functions/v1/google-callback`, state }) });
  }

  let corrida = null;
  try {
    corrida = quien.anotar ? await abrirCorrida(admin, TRABAJADOR) : null;
    const { cantidad, payload } = await correr(admin, quien.ownerId, recibidas);
    await cerrarCorrida(admin, corrida, { estado: "ok", cantidad, payload } as any);
    return json({ id: corrida?.id, estado: "ok", ...payload });
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    await cerrarCorrida(admin, corrida, { estado: "error", error: mensaje } as any);
    return json({ id: corrida?.id, estado: "error", error: mensaje }, 502);
  }
});
