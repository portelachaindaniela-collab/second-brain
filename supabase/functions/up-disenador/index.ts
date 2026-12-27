import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
import { HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { FIRMA, BUCKET, MAX_PLACAS, MAX_ESCENAS, OIDC, oidcValido, placasDeTexto, escenasDeTexto, necesitaDiseno, rutaDeAsset, estiloDeDia } from "./logic.mjs";

// Diseñador de UP. Lo llama la GitHub Action up-disenador con su token OIDC en x-github-oidc (o, a mano, con
// x-trabajador-secreto = up_disenador_secreto de Vault):
// - GET: los carruseles y reels que hay que armar, con sus placas o escenas ya leídas del texto.
// - POST { id, texto, placas: [png en base64] } o { id, texto, video: mp4 en base64 }: lo sube al bucket público y lo
//   guarda en la pieza.

const llavesGitHub = createRemoteJWKSet(new URL(`${OIDC.emisor}/.well-known/jwks`));

async function autorizado(admin: any, req: Request) {
  const token = req.headers.get("x-github-oidc");
  if (token) {
    try {
      const { payload } = await jwtVerify(token, llavesGitHub, { issuer: OIDC.emisor, audience: OIDC.audiencia });
      return oidcValido(payload);
    } catch {
      return false;
    }
  }
  const { data } = await admin.rpc("up_disenador_secreto_valido", { p_secreto: req.headers.get(HEADER_SECRETO) ?? "" });
  return data === true;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function anotar(admin: any, pieza: any, paso: { accion: string; detalle: string }, error: string | null = null) {
  const at = new Date().toISOString();
  await admin.from("up_corridas").insert({
    owner_id: pieza.owner_id, fecha: pieza.fecha, origen: "cron", estado: error ? "error" : "ok", error,
    pasos: [{ agente: "disenador", red: "instagram", ...paso, at }], iniciado_at: at, finalizado_at: at,
  });
}

// Avisa al Tablero que el Diseñador arrancó (o terminó) con estas piezas. Si falla, no frena el trabajo.
async function marcarTareas(admin: any, ids: string[], trabajando: boolean) {
  if (!ids.length) return;
  const { error } = await admin.rpc("up_tareas_marcar", { p_piezas: ids, p_trabajador: "disenador", p_trabajando: trabajando });
  if (error) console.error("up-disenador: no se pudo marcar el Tablero:", error.message);
}

function base64AByte(b64: string) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Falta la conexión a la base." }, 503);
  const admin = createClient(supabaseUrl, serviceKey);

  if (!(await autorizado(admin, req))) return json({ error: "No autorizado." }, 401);

  if (req.method === "GET") {
    const { data, error } = await admin.from("up_piezas")
      .select("id,owner_id,fecha,red,texto,estado,contenido,assets,assets_texto,up_calendario(tema_semana,tema_dia,tema_instagram)")
      .eq("red", "instagram").neq("estado", "publicado").not("texto", "is", null).order("fecha");
    if (error) return json({ error: error.message }, 500);
    const piezas = [];
    for (const p of (data || []).filter(necesitaDiseno)) {
      const antetitulo = (p.up_calendario as any)?.tema_semana ?? "";
      if (p.contenido?.formato === "reel") {
        const { escenas } = escenasDeTexto(p.texto);
        if (!escenas.length) {
          await admin.from("up_piezas").update({ assets: [], assets_texto: p.texto }).eq("id", p.id);
          await anotar(admin, p, { accion: "no pudo armar", detalle: "El texto no tiene escenas (cada una tiene que empezar con «Escena 1.», «Escena 2.»…)." }, "Sin escenas en el texto.");
          continue;
        }
        piezas.push({ id: p.id, fecha: p.fecha, texto: p.texto, tipo: "reel", antetitulo, escenas: escenas.slice(0, MAX_ESCENAS) });
        continue;
      }
      const { placas } = placasDeTexto(p.texto);
      if (!placas.length) {
        // Sin placas legibles no hay nada que armar; se marca para no reintentar hasta que cambie el texto.
        await admin.from("up_piezas").update({ assets: [], assets_texto: p.texto }).eq("id", p.id);
        await anotar(admin, p, { accion: "no pudo armar", detalle: "El texto no tiene placas (cada una tiene que empezar con «Placa 1.», «Placa 2.»…)." }, "Sin placas en el texto.");
        continue;
      }
      piezas.push({ id: p.id, fecha: p.fecha, texto: p.texto, tipo: "carrusel", estilo: estiloDeDia(p.up_calendario), antetitulo, placas: placas.slice(0, MAX_PLACAS) });
    }
    // La Action arranca a renderizar estas piezas: en el Tablero, el Diseñador pasa a «trabajando».
    await marcarTareas(admin, piezas.map(p => p.id), true);
    return json({ firma: FIRMA, piezas });
  }

  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Cuerpo inválido." }, 400); }
  const esVideo = typeof body?.video === "string" && body.video.length > 0;
  if (typeof body?.id !== "string" || typeof body?.texto !== "string" || (!esVideo && (!Array.isArray(body?.placas) || !body.placas.length))) {
    return json({ error: "Faltan id, texto, placas o video." }, 400);
  }

  const { data: pieza, error } = await admin.from("up_piezas").select("id,owner_id,fecha,texto,estado,assets").eq("id", body.id).maybeSingle();
  if (error || !pieza) return json({ error: "No existe la pieza." }, 404);
  // Si la dueña editó el texto mientras se renderizaba, estas placas ya no sirven: las arma la próxima corrida.
  if (pieza.texto !== body.texto || pieza.estado === "publicado") { await marcarTareas(admin, [pieza.id], false); return json({ descartado: true, motivo: "El texto cambió mientras se armaban las placas." }, 409); }

  const marca = Date.now();
  const urls: string[] = [];
  const archivos = esVideo ? [{ b64: body.video, ext: "mp4", tipo: "video/mp4" }] : body.placas.map((b64: string) => ({ b64, ext: "png", tipo: "image/png" }));
  for (let i = 0; i < archivos.length; i++) {
    const ruta = `${pieza.owner_id}/${pieza.id}/${marca}-${i + 1}.${archivos[i].ext}`;
    const { error: e } = await admin.storage.from(BUCKET).upload(ruta, base64AByte(archivos[i].b64), { contentType: archivos[i].tipo });
    if (e) { await marcarTareas(admin, [pieza.id], false); return json({ error: `No se pudo subir ${esVideo ? "el video" : `la placa ${i + 1}`}: ${e.message}` }, 500); }
    urls.push(admin.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl);
  }
  const { error: eUpd } = await admin.from("up_piezas").update({ assets: urls, assets_texto: body.texto }).eq("id", pieza.id);
  if (eUpd) { await marcarTareas(admin, [pieza.id], false); return json({ error: eUpd.message }, 500); }

  const viejas = (pieza.assets || []).map(rutaDeAsset).filter(Boolean);
  if (viejas.length) await admin.storage.from(BUCKET).remove(viejas);
  await anotar(admin, pieza, { accion: "armó", detalle: esVideo ? "El video del reel." : `${urls.length} ${urls.length === 1 ? "placa" : "placas"} del carrusel.` });
  return json({ id: pieza.id, assets: urls });
});
