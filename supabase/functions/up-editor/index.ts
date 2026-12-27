import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  promptEditor, leerPropuestas, promptChequeo, aplicarChequeo, promptVariantes, armarVariantes, alertasDe,
  normalizarPartidos, resumenTorneo, resumenSeleccion, contextoPDG, leerConfigPDG, urlPermitida, htmlATexto, parsearJson,
} from "./logic.mjs";

// Editor de UP (pantalla Piezas). La app llama con la sesión de la dueña (RLS):
// - { accion: "leer", material_id, excluir? }: lee el material, propone piezas y, si es de PDG, chequea sus datos.
// - { accion: "armar", pieza_id }: escribe las variantes de la pieza (las ya enviadas al calendario no se tocan).
// - { accion: "variante", pieza_id, nombre }: suma una variante para otra red o formato (newsletter, Threads…).
// La IA es Gemini (lee PDF directo); el texto también puede salir con Groq si Gemini se queda sin cuota.
// UP_EDITOR_MODEL elige otro modelo de Gemini para el editor (por ejemplo uno Pro, que lee mejor los materiales largos).

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = Deno.env.toObject();
const MODELO = env.UP_MODEL || "gemini-3.6-flash";
const MODELO_EDITOR = env.UP_EDITOR_MODEL || MODELO;
const MODELO_GROQ = env.UP_MODEL_GROQ || "openai/gpt-oss-120b";
const PDG_WEB = "https://pointdataglobal.netlify.app";
const TZ = "America/Argentina/Buenos_Aires";
const hoyAR = () => new Intl.DateTimeFormat("es-AR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());

class ErrorCuota extends Error {}

// El PDF se sube tal cual a Gemini (API de archivos) y se lo nombra en la consulta: pasarlo a base64 dentro de la
// función gasta más CPU de la que Supabase permite con un ebook de 10 MB.
async function subirPDF(archivo: Blob, nombre: string) {
  const base = "https://generativelanguage.googleapis.com";
  const inicio = await fetch(`${base}/upload/v1beta/files?key=${env.GEMINI_API_KEY}`, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(archivo.size), "X-Goog-Upload-Header-Content-Type": "application/pdf",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: nombre.slice(0, 100) } }),
    signal: AbortSignal.timeout(30000),
  });
  const destino = inicio.headers.get("x-goog-upload-url");
  if (inicio.status === 429) throw new ErrorCuota("Gemini llegó a su límite de consultas.");
  if (!destino) throw new Error(`Gemini no aceptó el archivo (HTTP ${inicio.status}).`);
  const r = await fetch(destino, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: archivo,
    signal: AbortSignal.timeout(90000),
  });
  let file = (await r.json().catch(() => ({})))?.file;
  if (!file?.uri) throw new Error(`No se pudo subir el PDF a Gemini (HTTP ${r.status}).`);
  for (let i = 0; file.state === "PROCESSING" && i < 20; i++) {
    await new Promise(res => setTimeout(res, 3000));
    file = await (await fetch(`${base}/v1beta/${file.name}?key=${env.GEMINI_API_KEY}`)).json();
  }
  if (file.state === "FAILED") throw new Error("Gemini no pudo leer el PDF.");
  return file.uri as string;
}

const enSegundoPlano = (tarea: Promise<unknown>) => {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(tarea); else return tarea;
};

async function gemini(modelo: string, prompt: { sistema: string; usuario: string }, pdf?: string) {
  if (!env.GEMINI_API_KEY) throw new Error("Falta la clave de Gemini (GEMINI_API_KEY).");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent?key=${env.GEMINI_API_KEY}`;
  const parts: any[] = [];
  if (pdf) parts.push({ file_data: { mime_type: "application/pdf", file_uri: pdf } });
  parts.push({ text: prompt.usuario });
  for (let intento = 0; ; intento++) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.sistema }] },
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 32768, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(110000),
    });
    const data = await r.json().catch(() => ({}));
    if ((r.status === 503 || r.status === 500) && intento < 2) { await new Promise(res => setTimeout(res, 4000 * (intento + 1))); continue; }
    if (r.status === 429) throw new ErrorCuota("Gemini llegó a su límite de consultas.");
    if (!r.ok) throw new Error(String(data?.error?.message || `Gemini respondió HTTP ${r.status}.`).replace(/AIza[0-9A-Za-z_-]+/g, "[clave]"));
    // A veces la respuesta llega cortada o con texto alrededor del JSON: se reintenta hasta dos veces.
    const cand = data?.candidates?.[0];
    try {
      return parsearJson(cand?.content?.parts?.filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("") ?? "");
    } catch (e) {
      if (intento < 2) continue;
      throw new Error(`${(e as Error).message}${cand?.finishReason && cand.finishReason !== "STOP" ? ` (Gemini cortó la respuesta: ${cand.finishReason})` : ""}`);
    }
  }
}

async function groq(prompt: { sistema: string; usuario: string }) {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODELO_GROQ, temperature: 0.4, response_format: { type: "json_object" }, messages: [{ role: "system", content: prompt.sistema }, { role: "user", content: prompt.usuario }] }),
    signal: AbortSignal.timeout(110000),
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 429) throw new ErrorCuota("Groq llegó a su límite de consultas.");
  if (!r.ok) throw new Error(data?.error?.message || `Groq respondió HTTP ${r.status}.`);
  return parsearJson(data?.choices?.[0]?.message?.content ?? "");
}

// Texto: Gemini y, si se queda sin cuota, Groq. Con PDF solo Gemini (Groq no lee PDF).
async function ia(prompt: { sistema: string; usuario: string }, opciones: { modelo?: string; pdf?: string } = {}) {
  try {
    return await gemini(opciones.modelo ?? MODELO, prompt, opciones.pdf);
  } catch (e) {
    if (e instanceof ErrorCuota && !opciones.pdf && env.GROQ_API_KEY) return await groq(prompt);
    throw e;
  }
}

// Lo que dice la base de PDG hoy: torneos 2026, goleadoras y Selección. Si algo no responde, se sigue sin eso.
async function datosPDG() {
  const config = leerConfigPDG(await (await fetch(`${PDG_WEB}/pdg-config.js`, { signal: AbortSignal.timeout(15000) })).text());
  if (!config) throw new Error("No pude leer la configuración pública de PDG.");
  const rest = async (consulta: string) => {
    const r = await fetch(`${config.url}/rest/v1/${consulta}`, { headers: { apikey: config.clave, Authorization: `Bearer ${config.clave}` }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`La base de PDG respondió HTTP ${r.status}.`);
    return r.json();
  };
  const anio = new Date().getFullYear();
  const [ap, cl, re, gol, sel] = await Promise.allSettled([
    rest("canchallena_femenino_partidos?torneo=eq.apertura&select=*"),
    rest("canchallena_femenino_partidos?torneo=eq.clausura&select=*"),
    rest(`reserva_fem_partidos?anio=eq.${anio}&select=*`),
    fetch(`${PDG_WEB}/.netlify/functions/scorers?torneo=clausura&season=${anio}`, { signal: AbortSignal.timeout(20000) }).then(r => r.json()),
    fetch(`${PDG_WEB}/seleccion-argentina/partidos.json`, { signal: AbortSignal.timeout(20000) }).then(r => r.json()),
  ]);
  const ok = (p: PromiseSettledResult<any>) => (p.status === "fulfilled" ? p.value : null);
  return contextoPDG({
    apertura: ok(ap) && resumenTorneo(`Apertura ${anio}`, normalizarPartidos(ok(ap), "apertura")),
    clausura: ok(cl) && resumenTorneo(`Clausura ${anio}`, normalizarPartidos(ok(cl), "clausura")),
    reserva: ok(re) && resumenTorneo(`Reserva ${anio}`, normalizarPartidos(ok(re), "reserva")),
    goleadoras: (ok(gol)?.rows ?? []).slice(0, 10).map((g: any) => ({ jugadora: g.Jugadora, equipo: g.Equipo, goles: g.G })),
    seleccion: resumenSeleccion(ok(sel)),
  }, hoyAR());
}

async function leerMaterial(db: any, material: any) {
  if (material.tipo === "link") {
    const url = urlPermitida(material.origen);
    if (!url) throw new Error("Solo puedo leer páginas públicas (http o https).");
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (UP editor)" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`La página respondió HTTP ${r.status}.`);
    return { texto: htmlATexto(await r.text()) };
  }
  const { data, error } = await db.storage.from("up-materiales").download(material.origen);
  if (error) throw new Error(`No pude abrir el archivo: ${error.message}`);
  if (material.tipo === "pdf") return { pdf: await subirPDF(data, material.titulo) };
  return { texto: (await data.text()).slice(0, 200000) };
}

async function leer(db: any, materialId: string, excluir: string[]) {
  const { data: material, error } = await db.from("up_materiales").select("*").eq("id", materialId).single();
  if (error) throw new Error(error.message);
  await db.from("up_materiales").update({ estado: "leyendo", error: null }).eq("id", materialId);
  try {
    const contenido = await leerMaterial(db, material);
    const prompt = promptEditor({ titulo: material.titulo, proyecto: material.proyecto, excluir });
    if (contenido.texto) prompt.usuario += `\n\nTEXTO DEL MATERIAL:\n${contenido.texto}`;
    let piezas = leerPropuestas(await ia(prompt, { modelo: MODELO_EDITOR, pdf: contenido.pdf }));
    if (!piezas.length) throw new Error("El editor no encontró piezas en el material.");
    if (material.proyecto === "pdg") piezas = aplicarChequeo(piezas, await ia(promptChequeo(piezas, await datosPDG())));
    const { data: ultimas } = await db.from("up_piezas_madre").select("orden").eq("material_id", materialId).order("orden", { ascending: false }).limit(1);
    const desde = (ultimas?.[0]?.orden ?? 0) + 1;
    const { error: e } = await db.from("up_piezas_madre").insert(piezas.map((p, i) => ({ ...p, material_id: materialId, orden: desde + i })));
    if (e) throw new Error(e.message);
    await db.from("up_materiales").update({ estado: "listo" }).eq("id", materialId);
    return { piezas: piezas.length };
  } catch (err) {
    const mensaje = err instanceof ErrorCuota ? "La IA llegó a su límite de consultas por ahora. Probá de nuevo en un rato." : (err instanceof Error ? err.message : String(err));
    await db.from("up_materiales").update({ estado: "error", error: mensaje }).eq("id", materialId);
    throw err;
  }
}

async function piezaConMaterial(db: any, piezaId: string) {
  const { data, error } = await db.from("up_piezas_madre").select("*, up_materiales(titulo, proyecto)").eq("id", piezaId).single();
  if (error) throw new Error(error.message);
  return data;
}

const fuentesDe = (pieza: any, contexto: string | null) => [pieza.titulo, pieza.dato, pieza.dato_detalle, pieza.resumen, pieza.fuente, contexto].filter(Boolean);

async function armar(db: any, piezaId: string) {
  const pieza = await piezaConMaterial(db, piezaId);
  await db.from("up_piezas_madre").update({ estado: "armando", error: null }).eq("id", piezaId);
  try {
    const contexto = pieza.up_materiales?.proyecto === "pdg" && pieza.chequeo ? await datosPDG() : null;
    const variantes = armarVariantes(await ia(promptVariantes(pieza, { material: pieza.up_materiales?.titulo, contexto })));
    if (!variantes.length) throw new Error("El redactor no devolvió variantes.");
    const { data: enviadas } = await db.from("up_variantes").select("red").eq("pieza_madre_id", piezaId).eq("estado", "enviada").eq("nombre", "");
    const fijas = new Set((enviadas ?? []).map((v: any) => v.red));
    const filas = variantes.filter(v => !fijas.has(v.red)).map(v => ({ ...v, nombre: "", pieza_madre_id: piezaId, estado: "borrador", alertas: alertasDe(v, fuentesDe(pieza, contexto)) }));
    if (filas.length) {
      const { error } = await db.from("up_variantes").upsert(filas, { onConflict: "pieza_madre_id,red,nombre" });
      if (error) throw new Error(error.message);
    }
    await db.from("up_piezas_madre").update({ estado: "lista" }).eq("id", piezaId);
    return { variantes: filas.length };
  } catch (err) {
    const mensaje = err instanceof ErrorCuota ? "La IA llegó a su límite de consultas por ahora. Probá de nuevo en un rato." : (err instanceof Error ? err.message : String(err));
    await db.from("up_piezas_madre").update({ estado: "error", error: mensaje }).eq("id", piezaId);
    throw err;
  }
}

async function variante(db: any, piezaId: string, nombre: string) {
  const pieza = await piezaConMaterial(db, piezaId);
  const contexto = pieza.up_materiales?.proyecto === "pdg" && pieza.chequeo ? await datosPDG() : null;
  const salida = await ia(promptVariantes(pieza, { material: pieza.up_materiales?.titulo, contexto, extra: nombre }));
  const texto = String(salida?.texto ?? "").trim();
  if (!texto) throw new Error("El redactor no devolvió texto.");
  const v = { red: "otra", nombre, texto, contenido: { formato: String(salida?.formato ?? nombre).trim() } };
  const { error } = await db.from("up_variantes").upsert({ ...v, pieza_madre_id: piezaId, estado: "borrador", alertas: alertasDe(v, fuentesDe(pieza, contexto)) }, { onConflict: "pieza_madre_id,red,nombre" });
  if (error) throw new Error(error.message);
  return { variantes: 1 };
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { global: { headers: { Authorization: auth } } });
  const { data: u } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ error: "Tenés que iniciar sesión." }, 401);
  const body = await req.json().catch(() => ({}));
  try {
    // Leer un material largo puede pasar el minuto: sigue en segundo plano y la pantalla mira el estado del material.
    if (body.accion === "leer" && body.material_id) {
      await db.from("up_materiales").update({ estado: "leyendo", error: null }).eq("id", body.material_id);
      enSegundoPlano(leer(db, body.material_id, Array.isArray(body.excluir) ? body.excluir.map(String).slice(0, 40) : []).catch(() => {}));
      return json({ leyendo: true });
    }
    if (body.accion === "armar" && body.pieza_id) return json(await armar(db, body.pieza_id));
    if (body.accion === "variante" && body.pieza_id && String(body.nombre ?? "").trim()) return json(await variante(db, body.pieza_id, String(body.nombre).trim().slice(0, 60)));
    return json({ error: "Pedido incompleto." }, 400);
  } catch (e) {
    if (e instanceof ErrorCuota) return json({ error: "La IA llegó a su límite de consultas por ahora. Probá de nuevo en un rato.", cuota: true }, 429);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
