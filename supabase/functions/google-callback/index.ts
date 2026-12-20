import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

function pagina(titulo: string, mensaje: string, ok: boolean) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${titulo}</title>
<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;
font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#fff;color:#1a1a19}
main{max-width:380px;padding:32px;text-align:center}
h1{font-size:20px;font-weight:600;margin:0 0 10px}
p{color:#62615d;line-height:1.6;margin:0}
.p{width:36px;height:36px;border-radius:50%;margin:0 auto 18px;background:${ok ? "#e1f5ee" : "#fcebeb"};
color:${ok ? "#0f6e56" : "#a32d2d"};display:flex;align-items:center;justify-content:center;font-size:19px}
</style></head><body><main><div class="p">${ok ? "✓" : "!"}</div>
<h1>${titulo}</h1><p>${mensaje}</p></main></body></html>`;
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errParam = url.searchParams.get("error");
  const html = { "Content-Type": "text/html; charset=utf-8" };

  if (errParam) {
    return new Response(pagina("No se conectó", "Cancelaste el permiso en Google. Podés volver a intentarlo desde la app.", false), { headers: html });
  }
  if (!code || !state) {
    return new Response(pagina("Faltan datos", "Google no devolvió el código. Probá de nuevo desde la app.", false), { status: 400, headers: html });
  }

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: fila } = await admin.from("oauth_states").select("*").eq("state", state).maybeSingle();
    if (!fila) {
      return new Response(pagina("El enlace venció", "Volvé a la app y tocá Conectar Google otra vez.", false), { status: 400, headers: html });
    }
    await admin.from("oauth_states").delete().eq("state", state);

    const redirectUri = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-callback`;
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
        client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
        redirect_uri: redirectUri,
        grant_type: "authorization_code"
      })
    });

    const tok = await resp.json();
    if (!resp.ok || !tok.access_token) {
      return new Response(pagina("Google rechazó la conexión", String(tok.error_description || tok.error || "Error desconocido"), false), { status: 400, headers: html });
    }

    let mail: string | null = null;
    try {
      const info = await fetch("https://www.googleapis.com/gmail/v1/users/me/profile", {
        headers: { Authorization: `Bearer ${tok.access_token}` }
      });
      if (info.ok) mail = (await info.json()).emailAddress ?? null;
    } catch (_) { /* el mail es opcional */ }

    const expira = new Date(Date.now() + (tok.expires_in ?? 3600) * 1000).toISOString();

    const { data: previo } = await admin.from("oauth_accounts")
      .select("id, refresh_token").eq("owner_id", fila.owner_id).eq("provider", "google").maybeSingle();

    const registro = {
      owner_id: fila.owner_id,
      provider: "google",
      external_id: mail,
      handle: mail,
      access_token: tok.access_token,
      refresh_token: tok.refresh_token ?? previo?.refresh_token ?? null,
      expires_at: expira,
      scopes: String(tok.scope ?? "").split(" ")
    };

    if (previo) await admin.from("oauth_accounts").update(registro).eq("id", previo.id);
    else await admin.from("oauth_accounts").insert(registro);

    return new Response(pagina("Google conectado", "Ya podés cerrar esta ventana y volver a Second brain. Tu agenda y tus mails van a aparecer ahí.", true), { headers: html });
  } catch (e) {
    return new Response(pagina("Algo falló", String(e), false), { status: 500, headers: html });
  }
});
