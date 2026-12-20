import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  CAMPOS_PLACES, MAX_RESULTADOS, validarBusqueda, consultaPlaces, lugarAProspecto, redDeUrl, extraerContactos, unirContactos,
  diagnosticar, puntaje, validarRedaccion, mensajesRedactar, separarMail } from "./logic.mjs";
import { urlPermitida } from "../pdg-agente/logic.mjs";
import { leerWeb } from "../pdg-agente/web.mjs";
import { ErrorIA, armarProveedores, conRespaldo, llamarModelo } from "../_shared/ia.mjs";

// Clientes (UP). La app manda { buscar: { rubro, ciudad, pagina? } } (busca en Google Maps, lee la web de cada negocio
// y guarda lo que encuentra) o { redactar: { id, servicios, firma } } (escribe el primer mail, que la dueña revisa).
// Nunca manda mails: eso lo hace Daniela desde su correo. Lee y escribe con la sesión de la dueña (RLS).
// Necesita GOOGLE_PLACES_API_KEY (Places API "New" de Google Cloud).

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = Deno.env.toObject();

async function buscarEnMaps(consulta: string, pagina: string | null) {
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY, "X-Goog-FieldMask": CAMPOS_PLACES },
    body: JSON.stringify({ textQuery: consulta, languageCode: "es", pageSize: MAX_RESULTADOS, ...(pagina && { pageToken: pagina }) }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = String(data?.error?.message ?? "").replace(/AIza[0-9A-Za-z_-]{20,}/g, "[clave]").slice(0, 200);
    throw new Error(r.status === 403 || r.status === 400 && /key/i.test(msg)
      ? `Google Maps no aceptó la clave (${msg || r.status}). Revisá que la clave tenga activada «Places API (New)».`
      : `Google Maps respondió con un error (HTTP ${r.status}${msg ? `: ${msg}` : ""}).`);
  }
  return { lugares: data?.places ?? [], siguiente: data?.nextPageToken ?? null };
}

async function leerHtml(web: string) {
  const url = urlPermitida(web);
  if (!url) return null;
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (UP clientes)", Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(9000) });
    if (!r.ok || !urlPermitida(r.url) || !(r.headers.get("content-type") || "").includes("html")) return null;
    return { url: r.url, html: (await r.text()).slice(0, 1_500_000) };
  } catch { return null; }
}

// La web de un negocio: la home y, si no hay mail, la página de contacto.
async function revisarWeb(p: any) {
  if (!p.web || redDeUrl(p.web)) {
    const red = p.web && redDeUrl(p.web);
    return { ...p, redes: red ? { [red]: p.web } : {}, emails: [], web_ok: undefined };
  }
  const home = await leerHtml(p.web);
  if (!home) return { ...p, redes: {}, emails: [], web_ok: false };
  let c: any = extraerContactos(home.html, home.url);
  if (!c.emails.length && c.paginaContacto) {
    const pc = await leerHtml(c.paginaContacto);
    if (pc) c = unirContactos(c, extraerContactos(pc.html, pc.url));
  }
  return { ...p, redes: c.redes, emails: c.emails, senales: c.senales, web_ok: true };
}

// De a 5 webs por vez, para no tardar una eternidad ni saturar.
async function enTandas<T, R>(items: T[], n: number, f: (x: T) => Promise<R>) {
  const salida: R[] = [];
  for (let i = 0; i < items.length; i += n) salida.push(...await Promise.all(items.slice(i, i + n).map(f)));
  return salida;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const { data: u, error: eU } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true };
  if (eU || !u?.user) return json({ error: "Iniciá sesión." }, 401);
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${jwt}` } } });

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Cuerpo inválido." }, 400); }

  if (body.buscar) {
    const v: any = validarBusqueda(body.buscar);
    if (!v.ok) return json({ error: v.error }, 400);
    if (!env.GOOGLE_PLACES_API_KEY) return json({ error: "Falta la clave de Google Maps: hay que cargar GOOGLE_PLACES_API_KEY en las variables de las funciones de Supabase." }, 503);
    let res;
    try { res = await buscarEnMaps(consultaPlaces(v.rubro, v.ciudad), v.pagina); } catch (e) { return json({ error: (e as Error).message }, 502); }
    const base = res.lugares.map((p: any) => lugarAProspecto(p, v)).filter(Boolean);
    const revisados = await enTandas(base, 5, revisarWeb);
    const filas = revisados.map(({ senales, web_ok, ...p }: any) => {
      const faltas = diagnosticar({ ...p, senales, web_ok });
      return { ...p, owner_id: u.user.id, faltas, puntaje: puntaje({ ...p, faltas }), updated_at: new Date().toISOString() };
    });
    const { data: antes } = await db.from("up_clientes").select("place_id").in("place_id", filas.map((f: any) => f.place_id));
    // El upsert solo pisa los datos del negocio: estado, mail y notas de Daniela no se tocan.
    const { error } = filas.length ? await db.from("up_clientes").upsert(filas, { onConflict: "owner_id,place_id" }) : { error: null };
    if (error) return json({ error: "Encontré los negocios pero no los pude guardar: " + error.message }, 500);
    return json({ encontrados: filas.length, nuevos: filas.length - (antes?.length ?? 0), siguiente: res.siguiente });
  }

  if (body.redactar) {
    const v: any = validarRedaccion(body.redactar);
    if (!v.ok) return json({ error: v.error }, 400);
    const { data: p, error } = await db.from("up_clientes").select("*").eq("id", v.id).maybeSingle();
    if (error) return json({ error: "No se pudo leer la base: " + error.message }, 500);
    if (!p) return json({ error: "No encontré ese negocio." }, 404);
    const provs = armarProveedores(env, "up-clientes", { groq: "openai/gpt-oss-120b", gemini: env.UP_MODEL || "gemini-3.6-flash" });
    if (!provs.length) return json({ error: "Falta configurar la IA (GROQ_API_KEY)." }, 503);
    const web: any = p.web && !redDeUrl(p.web) ? await leerWeb(p.web) : {};
    const mensajes = mensajesRedactar({ prospecto: p, servicios: v.servicios, firma: v.firma, textoWeb: web.texto });
    let texto = "";
    try {
      const { resultado } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: mensajes, temperature: 0.6, max_tokens: 900 }));
      texto = String((resultado as any)?.content ?? "").trim();
    } catch (e) {
      if (e instanceof ErrorIA) return json({ error: e.info.mensaje }, e.info.limite ? 429 : 502);
      throw e;
    }
    if (!texto) return json({ error: "La IA no devolvió el mail. Probá de nuevo." }, 502);
    const mail = separarMail(texto, p.nombre);
    const { data: fila, error: eG } = await db.from("up_clientes").update({ asunto: mail.asunto, mensaje: mail.cuerpo.slice(0, 5000), updated_at: new Date().toISOString() }).eq("id", p.id).select("*").single();
    if (eG) return json({ error: "Se escribió pero no se pudo guardar: " + eG.message, ...mail }, 500);
    return json({ cliente: fila });
  }

  return json({ error: "Pedido desconocido." }, 400);
});
