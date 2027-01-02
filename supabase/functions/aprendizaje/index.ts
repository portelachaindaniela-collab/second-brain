import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { identificarCorrida, abrirCorrida, cerrarCorrida, HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { conRespaldo, llamarModelo } from "../_shared/ia.mjs";
import {
  TRABAJADOR, MAX_POSTS, proveedores, leerPegado, postDeFx, postDeOembed, urlDePost, lunesDe, mensajesResumen, leerResumen,
} from "./logic.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": `authorization, x-client-info, apikey, content-type, ${HEADER_SECRETO}`,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function traerJson(url: string) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// Un post suelto, gratis: FxTwitter trae el texto completo; si no responde, el servicio oficial de X (corta los largos).
async function leerPost(pegado: unknown) {
  const { link } = leerPegado(pegado);
  if (!link) return json({ error: "Ese link no es de un post de X." }, 400);
  const post = postDeFx(await traerJson(`https://api.fxtwitter.com/${link.handle ?? "i"}/status/${link.id}`))
    ?? postDeOembed(await traerJson(`https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${encodeURIComponent(link.url)}`));
  if (!post) return json({ error: "No pude leer ese link. Pegá también el texto del post y lo guardo igual." }, 502);
  return json({ ...post, url: urlDePost(post.handle, link.id) });
}

// Los posts sin resumir, más los que ya estaban en el resumen de esta semana si se vuelve a armar.
async function armarResumen(admin: any, ownerId: string) {
  const semana = lunesDe();
  const { data: previo, error: errorPrevio } = await admin.from("aprendizaje_resumenes").select("id").eq("owner_id", ownerId).eq("semana", semana).maybeSingle();
  if (errorPrevio) throw new Error(`No se pudo leer el resumen de la semana: ${errorPrevio.message}`);
  const consulta = admin.from("aprendizaje_posts").select("id,texto,url,resumen_id,cuenta:aprendizaje_cuentas(handle)").eq("owner_id", ownerId);
  const { data, error } = await (previo ? consulta.or(`resumen_id.is.null,resumen_id.eq.${previo.id}`) : consulta.is("resumen_id", null))
    .order("created_at").limit(MAX_POSTS);
  if (error) throw new Error(`No se pudieron leer los posts: ${error.message}`);
  const nuevos = (data ?? []).filter((p: any) => !p.resumen_id).length;
  if (!nuevos) return { cantidad: 0, payload: { semana, posts_nuevos: 0, ideas: 0 } };

  const posts = data.map((p: any) => ({ id: p.id, texto: p.texto, url: p.url, handle: p.cuenta.handle }));
  const messages = mensajesResumen(posts);
  const { resultado, ia, respaldo } = await conRespaldo(proveedores(Deno.env.toObject()), async (prov: any) => {
    const m: any = await llamarModelo(prov, { messages, temperature: 0.3, max_tokens: 2500, reasoning_effort: "low", response_format: { type: "json_object" } }, { timeoutMs: 45000 });
    return leerResumen(m.content, posts);
  });

  const { data: guardado, error: errorGuardar } = await admin.from("aprendizaje_resumenes")
    .upsert({ owner_id: ownerId, semana, ...(resultado as any), created_at: new Date().toISOString() }, { onConflict: "owner_id,semana" }).select("id").single();
  if (errorGuardar) throw new Error(`No se pudo guardar el resumen: ${errorGuardar.message}`);
  const { error: errorMarcar } = await admin.from("aprendizaje_posts").update({ resumen_id: guardado.id }).eq("owner_id", ownerId).in("id", posts.map((p: any) => p.id));
  if (errorMarcar) throw new Error(`El resumen se guardó, pero no se pudieron marcar los posts: ${errorMarcar.message}`);
  const ideas = (resultado as any).ideas.length;
  return { cantidad: ideas, payload: { semana, posts_nuevos: nuevos, ideas, ia: respaldo ?? ia } };
}

// verify_jwt apagado: la corre pg_cron los domingos con el secreto de Vault, o la app con la sesión de la dueña.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let quien, body;
  try {
    body = await req.json().catch(() => ({}));
    quien = await identificarCorrida({ admin, req, clave: TRABAJADOR, body });
  } catch (e: any) {
    return json({ error: e?.message ?? String(e) }, e?.status ?? 500);
  }
  if (body?.accion === "leer_post") return await leerPost(body.link);

  let corrida = null;
  try {
    corrida = await abrirCorrida(admin, TRABAJADOR);
    const resultado = await armarResumen(admin, quien.ownerId);
    await cerrarCorrida(admin, corrida, { estado: "ok", ...resultado });
    return json({ id: corrida.id, estado: "ok", ...resultado.payload });
  } catch (e: any) {
    const mensaje = e?.message ?? String(e);
    await cerrarCorrida(admin, corrida, { estado: "error", error: mensaje });
    return json({ id: corrida?.id, estado: "error", error: mensaje }, 502);
  }
});
