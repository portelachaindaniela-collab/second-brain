import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { conRespaldo, llamarModelo, ErrorIA } from "../_shared/ia.mjs";
import { HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { proveedores, validarParrafos, mensajesCorregir, leerCorreccion, limpiarTextos, mensajesOrdenar, leerOrden } from "./logic.mjs";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function preguntar(messages: unknown[], leer: (contenido: unknown) => unknown) {
  const provs = proveedores(Deno.env.toObject());
  if (!provs.length) throw new ErrorIA({ status: 503, mensaje: "Falta configurar la IA en Supabase." });
  const { resultado } = await conRespaldo(provs, async (prov: any) => {
    const m: any = await llamarModelo(prov, { messages, temperature: 0, max_tokens: 3000, reasoning_effort: "low", response_format: { type: "json_object" } }, { timeoutMs: 45000 });
    return leer(m.content);
  });
  return resultado;
}

// La app, con la sesión de la dueña; o el servidor, con el secreto de los trabajadores (para probarla).
async function permitido(req: Request) {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const secreto = req.headers.get(HEADER_SECRETO);
  if (secreto) return (await admin.rpc("trabajador_secreto_valido", { p_secreto: secreto })).data === true;
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
  return !!jwt && !!(await admin.auth.getUser(jwt)).data?.user;
}

// { accion: 'corregir', parrafos } → { parrafos } | { accion: 'ordenar', textos, capitulos } → { capitulos: [{ titulo, ids }] }
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await permitido(req))) return json({ error: "Iniciá sesión de nuevo." }, 401);

  const body = await req.json().catch(() => ({}));
  try {
    if (body?.accion === "corregir") {
      const problema = validarParrafos(body.parrafos);
      if (problema) return json({ error: problema }, 400);
      return json({ parrafos: await preguntar(mensajesCorregir(body.parrafos), (c) => leerCorreccion(c, body.parrafos.length)) });
    }
    if (body?.accion === "ordenar") {
      const textos = limpiarTextos(body.textos);
      if (!textos.length) return json({ error: "No hay escritos sueltos para ordenar." }, 400);
      const capitulos = (Array.isArray(body.capitulos) ? body.capitulos : []).map(String).slice(0, 40);
      return json({ capitulos: await preguntar(mensajesOrdenar(textos, capitulos), (c) => leerOrden(c, textos)) });
    }
    return json({ error: "Pedido desconocido." }, 400);
  } catch (e) {
    const info = e instanceof ErrorIA ? (e as any).info : null;
    if (!info) console.error("escritor-ia:", e);
    return json({ error: info?.mensaje ?? "No se pudo completar. Probá de nuevo.", limite: info?.limite ?? null, esperar_s: info?.esperar_s ?? null }, info?.status === 429 ? 429 : 502);
  }
});
