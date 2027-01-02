import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { huellaAviso, yaAvisado, avisosRecientes, anotarAviso } from "../_shared/avisosEnviados.mjs";
import { avisoAprendizaje } from "../aprendizaje/logic.mjs";

function horaLocal(zona: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zona, hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' });
  const partes = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { hhmm: `${partes.hour}:${partes.minute}`, fecha: `${partes.year}-${partes.month}-${partes.day}` };
}

function dentroDeVentana(horaObjetivo: string, horaActual: string, minutos = 5) {
  const [oh, om] = horaObjetivo.split(':').map(Number);
  const [ah, am] = horaActual.split(':').map(Number);
  if ([oh, om, ah, am].some((n) => Number.isNaN(n))) return false;
  const objetivo = oh * 60 + om, actual = ah * 60 + am;
  return actual >= objetivo && actual < objetivo + minutos;
}

function coincideAlguno(mail: any, patrones: string[]) {
  if (!patrones.length) return false;
  const texto = `${mail.subject || ''} ${mail.from_name || ''} ${mail.from_addr || ''}`.toLowerCase();
  return patrones.some((p) => texto.includes(p));
}

// El JSON del scraper lo trae el trabajador `trabajador-scraper-empleo`; acá solo se lee su última corrida buena.
async function ultimoScraperEmpleo(admin: any) {
  const { data } = await admin.from('trabajos_corridas').select('payload')
    .eq('trabajador', 'scraper_empleo').eq('estado', 'ok')
    .order('iniciado_at', { ascending: false }).limit(1).maybeSingle();
  return data?.payload ?? null;
}

// El semáforo de la app de Valentina lo arma `trabajador-agenda-valentina`; acá solo va su frase si es de las últimas 30 h.
// Si esos mismos problemas ya te llegaron por notificación en las últimas 24 h, no se repiten enteros.
async function ultimaAgendaValentina(admin: any, ownerId: string) {
  const { data } = await admin.from('trabajos_corridas').select('payload,iniciado_at')
    .eq('trabajador', 'agenda_valentina').eq('estado', 'ok')
    .order('iniciado_at', { ascending: false }).limit(1).maybeSingle();
  if (!data?.payload?.resumen || Date.now() - Date.parse(data.iniciado_at) > 30 * 3600_000) return null;
  const rojos = (data.payload.avisos ?? []).filter((a: any) => a.nivel === 'rojo').map((a: any) => a.texto);
  if (rojos.length && yaAvisado(await avisosRecientes(admin, ownerId, 'agenda_valentina'), huellaAviso(rojos))) {
    return 'La agenda de Valentina sigue con el problema que ya te avisé.';
  }
  return data.payload.resumen as string;
}

async function construirResumen(admin: any, ownerId: string) {
  const inicioDia = new Date(); inicioDia.setUTCHours(0, 0, 0, 0);
  const finDia = new Date(inicioDia.getTime() + 24 * 3600_000);
  const [eventos, tareas, mailsRaw, reglasRes, scraper, agendaValentina, aprendizaje] = await Promise.all([
    admin.from('calendar_events').select('title,starts_at').eq('owner_id', ownerId).gte('starts_at', inicioDia.toISOString()).lt('starts_at', finDia.toISOString()).order('starts_at').limit(8),
    admin.from('tasks').select('title').eq('owner_id', ownerId).eq('done', false).order('touched_at', { ascending: true }).limit(5),
    admin.from('emails').select('subject,from_name,from_addr').eq('owner_id', ownerId).eq('is_unread', true).order('received_at', { ascending: false }).limit(200),
    admin.from('mail_reglas').select('tipo,patron').eq('owner_id', ownerId),
    ultimoScraperEmpleo(admin),
    ultimaAgendaValentina(admin, ownerId),
    admin.from('aprendizaje_resumenes').select('semana,ideas').eq('owner_id', ownerId).order('semana', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const evs = eventos.data || [];
  const tas = tareas.data || [];
  const reglas = reglasRes.data || [];
  const excluir = reglas.filter((r: any) => r.tipo === 'excluir').map((r: any) => String(r.patron).toLowerCase());
  const incluir = reglas.filter((r: any) => r.tipo === 'incluir').map((r: any) => String(r.patron).toLowerCase());
  const relevantes = (mailsRaw.data || []).filter((m: any) => !coincideAlguno(m, excluir));
  const importantes = relevantes.filter((m: any) => coincideAlguno(m, incluir));

  const partes: string[] = [];
  partes.push(evs.length ? `Tenés ${evs.length} evento${evs.length === 1 ? '' : 's'} hoy: ${evs.map((e: any) => e.title).join(', ')}.` : 'No tenés eventos agendados para hoy.');
  partes.push(tas.length ? `Tareas pendientes: ${tas.map((t: any) => t.title).join(', ')}.` : 'No tenés tareas pendientes.');
  if (!relevantes.length) partes.push('No tenés mails sin leer que te importen.');
  else if (importantes.length) partes.push(`Tenés ${relevantes.length} mail${relevantes.length === 1 ? '' : 's'} sin leer, ${importantes.length} importante${importantes.length === 1 ? '' : 's'}: ${importantes.map((m: any) => m.subject || '(sin asunto)').join(', ')}.`);
  else partes.push(`Tenés ${relevantes.length} mail${relevantes.length === 1 ? '' : 's'} sin leer.`);

  if (scraper?.fin) {
    const finMs = Date.parse(/[zZ]$|[+-]\d\d:\d\d$/.test(scraper.fin) ? scraper.fin : scraper.fin + 'Z');
    const horas = Number.isFinite(finMs) ? (Date.now() - finMs) / 3600_000 : Infinity;
    if (horas <= 30) {
      const nuevas = scraper.publicados ?? scraper.nuevos_totales ?? 0;
      partes.push(nuevas ? `El buscador de empleo encontró ${nuevas} oferta${nuevas === 1 ? '' : 's'} nueva${nuevas === 1 ? '' : 's'}.` : 'El buscador de empleo no encontró ofertas nuevas.');
    }
  }
  if (agendaValentina) partes.push(agendaValentina);
  const avisoDeAprendizaje = avisoAprendizaje(aprendizaje.data);
  if (avisoDeAprendizaje) partes.push(avisoDeAprendizaje);
  return partes.join(' ');
}

Deno.serve(async () => {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!vapidPublic || !vapidPrivate) {
    return new Response(JSON.stringify({ error: 'Faltan las claves VAPID.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
  // Contacto que piden los servicios de push (mailto: o https:). Va la web, no un mail, porque el repo es público.
  webpush.setVapidDetails('https://danielaportelachain.vercel.app', vapidPublic, vapidPrivate);

  const { data: subs, error } = await admin.from('push_subscriptions').select('*').eq('activo', true);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });

  let enviados = 0;
  for (const sub of subs || []) {
    const { hhmm, fecha } = horaLocal(sub.zona_horaria || 'America/Argentina/Buenos_Aires');
    if (sub.ultimo_enviado_en === fecha) continue;
    if (!dentroDeVentana(sub.hora_local, hhmm)) continue;
    try {
      const texto = await construirResumen(admin, sub.owner_id);
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ titulo: 'Tu resumen del día', texto }),
      );
      await admin.from('push_subscriptions').update({ ultimo_enviado_en: fecha }).eq('id', sub.id);
      await anotarAviso(admin, { ownerId: sub.owner_id, origen: 'resumen_diario', titulo: 'Tu resumen del día', texto });
      enviados++;
    } catch (e: any) {
      const status = e?.statusCode;
      if (status === 404 || status === 410) await admin.from('push_subscriptions').update({ activo: false }).eq('id', sub.id);
      console.error('resumen-diario: falló el envío', sub.id, String(e));
    }
  }
  return new Response(JSON.stringify({ enviados }), { headers: { 'Content-Type': 'application/json' } });
});
