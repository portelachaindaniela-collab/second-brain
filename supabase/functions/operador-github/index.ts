import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { armarProveedores, conRespaldo, llamarModelo } from "../_shared/ia.mjs";
import { HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { REPO, ultimasPorAction, cambios, recortarLog, mensajesExplicar, leerExplicacion, pedidoArreglo } from "./logic.mjs";

// Operador · GitHub. La corre el cron cada hora con el secreto de los trabajadores: lee las últimas corridas de las
// Actions del repo y las guarda en oficina_github (la Oficina las muestra en el Operador y en «Te toca»). Si una falló,
// la explica con la IA y deja un pedido de arreglo a Sistemas (pendiente: Daniela lo aprueba). Escribe con permisos de
// servicio, siempre a nombre de la dueña. El log se lee solo si hay GITHUB_TOKEN; sin token se explica con los pasos.

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const env = Deno.env.toObject();
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "second-brain-operador" };
if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;

async function github(ruta: string) {
  const r = await fetch(`https://api.github.com/repos/${REPO}${ruta}`, { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`GitHub respondió ${r.status} en ${ruta.split("?")[0]}`);
  return r;
}

// Los pasos que fallaron y el final del log del primer trabajo que falló.
async function detalle(runId: number) {
  const { jobs = [] } = await (await github(`/actions/runs/${runId}/jobs?per_page=30`)).json();
  const fallidos = jobs.filter((j: any) => j.conclusion === "failure");
  const pasos = fallidos.flatMap((j: any) => (j.steps || []).filter((s: any) => s.conclusion === "failure").map((s: any) => s.name));
  let log = "";
  if (env.GITHUB_TOKEN && fallidos[0]) {
    try { log = recortarLog(await (await github(`/actions/jobs/${fallidos[0].id}/logs`)).text()); } catch (e) { console.error("operador-github: no pude leer el log", (e as Error).message); }
  }
  return { pasos, log };
}

async function explicar(u: any) {
  const { pasos, log } = await detalle(u.run_id).catch(() => ({ pasos: [], log: "" }));
  const provs = armarProveedores(env, "operador-github", { groq: "openai/gpt-oss-120b" });
  const { resultado } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: mensajesExplicar({ nombre: u.nombre, pasos, log }), temperature: 0.2, max_tokens: 700 }, { timeoutMs: 60000 }));
  return { ...leerExplicacion((resultado as any)?.content, u.nombre), log };
}

async function revisar(owner: string) {
  const { workflow_runs = [] } = await (await github("/actions/runs?branch=master&per_page=80")).json();
  const ultimas = ultimasPorAction(workflow_runs);
  const { data: guardadas, error } = await admin.from("oficina_github").select("*").eq("owner_id", owner);
  if (error) throw new Error(error.message);
  const { explicar: nuevas, actualizar } = cambios(ultimas, guardadas || []);
  const ahora = new Date().toISOString();
  for (const u of actualizar) {
    const { error: e } = await admin.from("oficina_github").upsert({ owner_id: owner, ...u, revisado: ahora }, { onConflict: "owner_id,workflow" });
    if (e) console.error("operador-github: no pude guardar", e.message);
  }
  const pedidos: any[] = [];
  for (const u of nuevas) {
    let ex: any;
    try { ex = await explicar(u); } catch (e) { console.error("operador-github: no pude explicar", (e as Error).message); ex = leerExplicacion("", u.nombre); }
    // Un solo pedido abierto por Action: si ya hay uno pendiente, no se repite.
    const anterior = (guardadas || []).find((g: any) => g.workflow === u.workflow);
    let solicitud_id = anterior?.solicitud_id ?? null;
    const { data: abierto } = solicitud_id ? await admin.from("oficina_solicitudes").select("id").eq("id", solicitud_id).eq("estado", "pendiente").maybeSingle() : { data: null };
    if (!abierto) {
      const { data: s, error: eS } = await admin.from("oficina_solicitudes").insert({ owner_id: owner, ...pedidoArreglo({ ...u, ...ex }) }).select("id").single();
      if (eS) console.error("operador-github: no pude dejar el pedido", eS.message); else { solicitud_id = s.id; pedidos.push(s.id); }
    }
    const { error: e } = await admin.from("oficina_github").upsert({ owner_id: owner, ...u, explicacion: ex.explicacion, breve: ex.breve, solicitud_id, revisado: ahora }, { onConflict: "owner_id,workflow" });
    if (e) console.error("operador-github: no pude guardar", e.message);
  }
  return { actions: ultimas.length, fallando: ultimas.filter((u: any) => u.conclusion === "failure").map((u: any) => u.nombre), explicadas: nuevas.length, pedidos, log: Boolean(env.GITHUB_TOKEN) };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const secreto = req.headers.get(HEADER_SECRETO);
  const { data: valido } = secreto ? await admin.rpc("trabajador_secreto_valido", { p_secreto: secreto }) : { data: false };
  if (valido !== true) return json({ error: "Secreto inválido." }, 401);
  const { data } = await admin.from("pdg_agentes").select("owner_id").limit(1000);
  const duenas = [...new Set((data || []).map((x: any) => x.owner_id))] as string[];
  try {
    return json({ revisado: await Promise.all(duenas.map(revisar)) });
  } catch (e) {
    console.error("operador-github:", (e as Error).message);
    return json({ error: (e as Error).message }, 502);
  }
});
