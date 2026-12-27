import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const json = { ...cors, "Content-Type": "application/json" };

function decodificar(datos: string) {
  const limpio = datos.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(limpio);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}

function buscarParte(parte: any, tipo: string): string | null {
  if (!parte) return null;
  if (parte.mimeType === tipo && parte.body?.data) return decodificar(parte.body.data);
  for (const hija of parte.parts ?? []) {
    const r = buscarParte(hija, tipo);
    if (r) return r;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const { gmail_id } = await req.json();
    if (!gmail_id) return new Response(JSON.stringify({ error: "Falta el id" }), { status: 400, headers: json });

    const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: userData } = await admin.auth.getUser(jwt);
    const user = userData?.user;
    if (!user) return new Response(JSON.stringify({ error: "Sesión inválida" }), { status: 401, headers: json });

    const { data: cuenta } = await admin.from("oauth_accounts")
      .select("*").eq("owner_id", user.id).eq("provider", "google").maybeSingle();
    if (!cuenta) return new Response(JSON.stringify({ error: "Google no está conectado" }), { status: 400, headers: json });

    let token = cuenta.access_token;
    if (!cuenta.expires_at || new Date(cuenta.expires_at).getTime() - 60_000 <= Date.now()) {
      const r = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
          client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
          refresh_token: cuenta.refresh_token,
          grant_type: "refresh_token"
        })
      });
      const t = await r.json();
      if (!r.ok || !t.access_token) return new Response(JSON.stringify({ error: "reconectar" }), { status: 400, headers: json });
      token = t.access_token;
      await admin.from("oauth_accounts").update({
        access_token: token,
        expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString()
      }).eq("id", cuenta.id);
    }

    const det = await fetch(
      `https://www.googleapis.com/gmail/v1/users/me/messages/${gmail_id}?format=full`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!det.ok) return new Response(JSON.stringify({ error: "No se pudo leer el mensaje" }), { status: 400, headers: json });

    const m = await det.json();
    const h: Record<string, string> = {};
    for (const x of m.payload?.headers ?? []) h[x.name.toLowerCase()] = x.value;

    const texto = buscarParte(m.payload, "text/plain");
    const html = buscarParte(m.payload, "text/html");

    return new Response(JSON.stringify({
      asunto: h["subject"] ?? "(sin asunto)",
      de: h["from"] ?? "",
      fecha: h["date"] ?? "",
      texto,
      html,
      snippet: m.snippet ?? "",
      url: `https://mail.google.com/mail/u/0/#inbox/${m.threadId}`
    }), { headers: json });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: json });
  }
});
