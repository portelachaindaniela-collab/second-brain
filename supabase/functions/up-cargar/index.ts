import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { BUCKET, leerPermiso, huella, rutaValida } from "./logic.mjs";

// Cambia un permiso de un solo uso por un link para subir un archivo, y nada más que ese, a la ruta anotada.
// Se despliega con verify_jwt desactivado: quien no trae un permiso vigente no puede hacer nada.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Usá POST." }, 405);
  const permiso = leerPermiso(await req.json().catch(() => null));
  if (!permiso) return json({ error: "Permiso inválido." }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const ahora = new Date().toISOString();
  // Marcarlo como usado y leerlo es un solo paso: dos pedidos a la vez no pueden usar el mismo permiso.
  const { data, error } = await admin.from("up_permisos_carga").update({ usado_at: ahora })
    .eq("huella", await huella(permiso)).is("usado_at", null).gt("vence", ahora).select("ruta").maybeSingle();
  if (error) { console.error("up-cargar:", error.message); return json({ error: "No se pudo revisar el permiso." }, 500); }
  if (!data || !rutaValida(data.ruta)) return json({ error: "Permiso inválido." }, 401);
  const { data: subida, error: e2 } = await admin.storage.from(BUCKET).createSignedUploadUrl(data.ruta);
  if (e2) { console.error("up-cargar:", e2.message); return json({ error: "No se pudo preparar la subida." }, 500); }
  return json({ ruta: data.ruta, url: subida.signedUrl });
});
