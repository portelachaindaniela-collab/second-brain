import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { ErrorIA, conRespaldo, llamarModelo } from "../_shared/ia.mjs";
import { FUENTES, proveedores, mensajesOrdenar, parsearJson, leerCampanas, leerFeed, notasParaIA } from "./logic.mjs";

// Investigador de campañas de UP. Lo dispara pg_cron los lunes (con x-trabajador-secreto) o la dueña desde la
// pantalla Campañas (con su sesión). Lee noticias de publicidad y marketing y deja hasta 5 campañas nuevas en up_campanas.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": `authorization, x-client-info, apikey, content-type, ${HEADER_SECRETO}`,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = Deno.env.toObject();

// Groq (gpt-oss) piensa antes de contestar: con poco razonamiento y salida JSON le queda lugar para la respuesta.
const modelo = (prov: any, messages: any[]) => llamarModelo(prov, {
  messages, temperature: 0.3, max_tokens: 3000, response_format: { type: "json_object" },
  ...(prov.nombre === "groq" && { reasoning_effort: "low" }),
});

// Cada fuente por separado: si una no responde, se sigue con las otras.
async function traerNotas() {
  return await Promise.all(FUENTES.map(async f => {
    try {
      const r = await fetch(f.url, { headers: { "User-Agent": "Mozilla/5.0 (UP investigador de campañas)", Accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) { console.warn(`up-campanas: ${f.nombre} respondió HTTP ${r.status}`); return []; }
      return leerFeed(await r.text(), f.nombre);
    } catch (e) {
      console.warn(`up-campanas: ${f.nombre} no respondió (${e instanceof Error ? e.message : String(e)})`);
      return [];
    }
  }));
}

async function investigar(admin: any, provs: any[], ownerId: string, porFuente: any[][]) {
  const { data: previas } = await admin.from("up_campanas").select("marca,campana,fuente_url").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(60);
  const yaVistas = (previas || []).map((c: any) => `${c.marca} — ${c.campana}`);
  const { notas, texto } = notasParaIA(porFuente, (previas || []).map((c: any) => c.fuente_url));
  if (!notas.length) return { nuevas: 0, ia: null };
  const { resultado: campanas, ia } = await conRespaldo(provs, async (prov: any) => {
    const m = await modelo(prov, mensajesOrdenar(texto, yaVistas));
    let salida;
    try { salida = parsearJson(m.content); } catch (e) {
      console.error(`up-campanas: ${prov.nombre} contestó sin JSON: ${String(m.content ?? "(vacío)").slice(0, 300)}`);
      throw e;
    }
    return leerCampanas(salida, notas, (previas || []).map((c: any) => c.fuente_url));
  });
  if (campanas.length) {
    const { error } = await admin.from("up_campanas").insert(campanas.map(c => ({ ...c, owner_id: ownerId })));
    if (error) throw new Error(error.message);
  }
  return { nuevas: campanas.length, ia };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  // Quién corre: el cron (para cada dueña de UP) o la dueña con su sesión.
  let duenas: string[] = [];
  const secreto = req.headers.get(HEADER_SECRETO);
  if (secreto) {
    const { data: valido } = await admin.rpc("trabajador_secreto_valido", { p_secreto: secreto });
    if (valido !== true) return json({ error: "Secreto inválido." }, 401);
    const { data } = await admin.from("up_voz").select("owner_id");
    duenas = [...new Set((data || []).map((x: any) => x.owner_id))];
  } else {
    const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
    const { data, error } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true };
    if (error || !data?.user) return json({ error: "Iniciá sesión." }, 401);
    duenas = [data.user.id];
  }

  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA (GROQ_API_KEY, OPENROUTER_API_KEY o GEMINI_API_KEY_BS67)." }, 503);
  try {
    const porFuente = await traerNotas();
    if (!porFuente.some(l => l.length)) return json({ error: "No pude leer ningún sitio de noticias de publicidad. Probá de nuevo más tarde." }, 502);
    let nuevas = 0;
    for (const owner of duenas) nuevas += (await investigar(admin, provs, owner, porFuente)).nuevas;
    return json({ nuevas, mensaje: nuevas ? `Encontré ${nuevas} ${nuevas === 1 ? "campaña nueva" : "campañas nuevas"}.` : "No encontré campañas nuevas esta vez. Probá de nuevo más tarde." });
  } catch (e) {
    if (e instanceof ErrorIA) return json({ error: e.info.mensaje }, e.info.limite ? 429 : 502);
    const detalle = e instanceof Error ? e.message : String(e);
    console.error("up-campanas:", detalle);
    return json({ error: `No pude buscar campañas (${detalle}).` }, 502);
  }
});
