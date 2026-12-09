import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { conRespaldo, llamarModelo, ErrorIA } from "../_shared/ia.mjs";
import { HEADER_SECRETO } from "../_shared/trabajador.mjs";
import { armarMensajes as mensajesAgentePdg, DE_MARKETING } from "../pdg-agente/logic.mjs";
import {
  MARIA, plantel, validarObjetivo, proveedoresMaria, proveedoresAgentes, conBusqueda, mensajesPlan, leerPlan, planEnTexto,
  siguienteTarea, faltanTareas, pedidoTarea, mensajesInvestigar, mensajesRevision, leerRevision, aplicarResultado, etapaTerminada,
  mensajesCierre, resumenDe, recortar, semanaBA, rutinasPendientes, pedidoRutina, MARCA_RUTINA, resumenSemana, ASUNTO_RESUMEN,
  tareaHacible, pedidoDeTarea, PLAN_TAREAS, OBJETIVO_TAREAS,
} from "./logic.mjs";
import { REGLA_PIEZAS } from "../oficina-chat/logic.mjs";
import { leerNumeros, conPiezas } from "../_shared/salida.ts";

// María directora. Con sesión: { objetivo } crea una misión; { mision_id, indicacion } le suma una indicación de
// Daniela; { mision_id, accion: 'pausar' | 'seguir' | 'avanzar' }. Con el secreto (cron cada 3 minutos): avanza un paso
// de cada misión activa. Escribe con permisos de servicio pero siempre filtrando por la dueña de la misión.

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": `authorization, x-client-info, apikey, content-type, ${HEADER_SECRETO}`, "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = Deno.env.toObject();
const TZ = "America/Argentina/Buenos_Aires";
const hoyISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const hoy = () => new Intl.DateTimeFormat("es-AR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const ACTIVAS = ["planificando", "trabajando", "cerrando"];
const MAX_FALLAS = 3;

const contenido = (m: any) => String(m?.content ?? "").trim();
async function pensar(provs: any[], messages: any[], max_tokens = 4000, timeoutMs = 120000) {
  const { resultado, ia } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages, temperature: 0.4, max_tokens }, { timeoutMs }));
  const texto = contenido(resultado);
  if (!texto) throw new Error("La IA no devolvió texto.");
  return { texto, ia };
}

async function correo(m: any, asunto: string, cuerpo: string) {
  const fila = { owner_id: m.owner_id, de: MARIA, para: "daniela", asunto: recortar(asunto, 200), cuerpo: recortar(cuerpo, 60000), mision_id: m.id, hilo_id: m.plan?.hilo_id ?? null };
  const { data, error } = await admin.from("sb_correo").insert(fila).select("id").single();
  if (error) console.error("maria-directora: no se pudo mandar el correo", error.message);
  return data?.id ?? null;
}

async function equipoDe(owner: string) {
  const { data, error } = await admin.from("pdg_agentes").select("clave,nombre,rol,instrucciones").eq("owner_id", owner).order("orden");
  if (error) throw new Error(error.message);
  return data || [];
}
async function manualDe(owner: string) {
  const { data } = await admin.from("pdg_manual").select("texto").eq("owner_id", owner).maybeSingle();
  return data?.texto ?? "";
}

// ---------- Pasos ----------
async function planificar(m: any) {
  const [agentes, manual] = await Promise.all([equipoDe(m.owner_id), manualDe(m.owner_id)]);
  const equipo = plantel(agentes);
  const { texto } = await pensar(proveedoresMaria(env), mensajesPlan({ objetivo: m.objetivo, equipo, indicaciones: m.indicaciones, manual, hoy: hoy() }), 4000);
  const plan: any = leerPlan(texto, equipo);
  if (!plan) throw new Error("No pude armar un plan válido.");
  const nombres = Object.fromEntries(equipo.map(a => [a.id, a.nombre]));
  const mision = { ...m, plan };
  const hilo = await correo(mision, `Misión: ${plan.titulo} — el plan`, `Recibí tu encargo y ya armé el plan. Voy a ir repartiendo el trabajo y te escribo cuando termine cada etapa. Si querés cambiar algo, respondeme este correo.\n\n${planEnTexto(plan, nombres)}`);
  return { titulo: plan.titulo, estado: "trabajando", plan: { ...plan, hilo_id: hilo, nombres } };
}

async function trabajar(m: any) {
  const plan = m.plan;
  const tarea: any = siguienteTarea(plan);
  if (!tarea) return faltanTareas(plan) ? { estado: "error", error: "Quedaron tareas que esperan a otras que no se pueden hacer." } : { estado: "cerrando" };
  const nombre = plan.nombres?.[tarea.agente] ?? tarea.agente;
  let resultado: string, trabajo_id: string | null = null;
  const clave = tarea.agente === MARIA ? null : tarea.agente.split(":")[1];
  const [agente, manual] = clave ? await Promise.all([
    admin.from("pdg_agentes").select("nombre,rol,instrucciones").eq("owner_id", m.owner_id).eq("clave", clave).maybeSingle().then((r: any) => r.data),
    manualDe(m.owner_id),
  ]) : [null, ""];
  // Si el agente ya no está en el equipo (se retiró), la tarea la hace María en vez de trabar la misión.
  if (!agente) {
    ({ texto: resultado } = await pensar(conBusqueda(proveedoresMaria(env)), mensajesInvestigar({ plan, tarea, objetivo: m.objetivo, indicaciones: m.indicaciones, hoy: hoy() }), 4000, 140000));
  } else {
    const pedido = pedidoTarea(plan, tarea, m.objetivo, m.indicaciones);
    const { texto, ia } = await pensar(proveedoresAgentes(env), mensajesAgentePdg({ manual, agente, cuenta: null, pedido, hoy: hoy() }), 4000, 100000);
    resultado = texto;
    // Queda también en el archivo de PDG, como borrador.
    const { data: t, error } = await admin.from("pdg_trabajos").insert({ owner_id: m.owner_id, cuenta_id: null, agente: clave, pedido: recortar(`Misión de María «${plan.titulo}»: ${tarea.encargo}`, 4000), texto, modelo: ia }).select("id").single();
    if (error) console.error("maria-directora: no se pudo guardar en PDG", error.message); else trabajo_id = t.id;
  }
  const { texto: rev } = await pensar(proveedoresMaria(env), mensajesRevision({ plan, tarea, nombre, resultado, objetivo: m.objetivo }), 600, 60000);
  const revision = leerRevision(rev);
  const nuevo: any = aplicarResultado(plan, tarea.id, { resultado, revision, trabajo_id });
  const etapa = etapaTerminada(nuevo, tarea.id);
  if (etapa !== null) {
    const e = nuevo.etapas[etapa];
    const lineas = e.tareas.map((id: string) => nuevo.tareas.find((t: any) => t.id === id)).map((t: any) => `### ${nuevo.nombres?.[t.agente] ?? t.agente}: ${t.encargo}\n${recortar(t.resultado, 700)}`);
    await correo({ ...m, plan: nuevo }, `Misión: ${plan.titulo} — terminó «${e.titulo}»`, `Terminó la etapa ${etapa + 1} de ${nuevo.etapas.length}. Esto es lo principal de cada entrega (lo completo está en PDG › Marketing y archivo):\n\n${lineas.join("\n\n")}`);
  }
  return { plan: nuevo };
}

async function cerrar(m: any) {
  const { texto: documento } = await pensar(proveedoresMaria(env), mensajesCierre({ plan: m.plan, objetivo: m.objetivo, indicaciones: m.indicaciones, nombres: m.plan.nombres, hoy: hoy() }), 9000, 150000);
  const { data: doc, error } = await admin.from("docs").insert({ owner_id: m.owner_id, title: `Misión de María: ${m.plan.titulo}`, body: documento, tags: ["maria"] }).select("id").single();
  if (error) console.error("maria-directora: no se pudo guardar el doc", error.message);
  const resumen = resumenDe(documento);
  await correo(m, `Misión: ${m.plan.titulo} — terminada`, `${resumen ? `${resumen}\n\n` : ""}Terminamos. Abajo va el documento completo${doc ? " (también quedó en tus Docs)" : ""}. Las ideas para redes las podés mandar al calendario de UP desde este correo.\n\n---\n\n${documento}`);
  return { estado: "terminada", documento, doc_id: doc?.id ?? null };
}

// ---------- Rutina semanal ----------
const TRABAJANDO = "(Trabajando en esto…)";
// Una rutina por vuelta para cada dueña: la primera que toca y se puede hacer. Antes de llamar a la IA deja el trabajo
// anotado (candado: la vuelta siguiente no la repite); si algo falla, lo borra para que se reintente.
async function rutina(owner: string) {
  const ahora = new Date();
  const sem = semanaBA(ahora);
  // Los candados que quedaron colgados (la función se cortó) se sacan para reintentar.
  await admin.from("pdg_trabajos").delete().eq("owner_id", owner).eq("texto", TRABAJANDO).lt("created_at", new Date(ahora.getTime() - 10 * 60000).toISOString());
  const [{ data: equipo }, { data: hechas }] = await Promise.all([
    admin.from("pdg_agentes").select("clave,nombre,rol,instrucciones").eq("owner_id", owner),
    admin.from("pdg_trabajos").select("agente").eq("owner_id", owner).like("pedido", `${MARCA_RUTINA}:%`).gte("created_at", sem.desde),
  ]);
  const pendientes = rutinasPendientes({ equipo: (equipo || []).map((a: any) => a.clave), hechas: (hechas || []).map((t: any) => t.agente), ahora });
  for (const r of pendientes as any[]) {
    let cuenta: any = null;
    if (r.cuenta) {
      // La cuenta en esas etapas con la próxima acción más cerca, que este agente no haya tocado en 3 semanas.
      const { data: recientes } = await admin.from("pdg_trabajos").select("cuenta_id").eq("owner_id", owner).eq("agente", r.clave).not("cuenta_id", "is", null).gte("created_at", new Date(ahora.getTime() - 21 * 86400000).toISOString());
      const evitar = new Set((recientes || []).map((x: any) => x.cuenta_id));
      const { data: cuentas } = await admin.from("pdg_cuentas").select("*").eq("owner_id", owner).in("etapa", r.cuenta).order("proxima_fecha", { ascending: true, nullsFirst: false }).order("updated_at").limit(30);
      cuenta = (cuentas || []).find((c: any) => !evitar.has(c.id)) ?? null;
      if (!cuenta && !r.sinCuentaIgual) continue;
    }
    const agente = (equipo || []).find((a: any) => a.clave === r.clave);
    const { data: candado, error: eC } = await admin.from("pdg_trabajos").insert({ owner_id: owner, cuenta_id: cuenta?.id ?? null, agente: r.clave, pedido: pedidoRutina(r), texto: TRABAJANDO, modelo: "rutina" }).select("id").single();
    if (eC) throw new Error(eC.message);
    try {
      const [manual, numeros] = await Promise.all([manualDe(owner), r.numeros ? leerNumeros(admin, owner).catch(() => "") : Promise.resolve("")]);
      const { texto, ia } = await pensar(proveedoresAgentes(env), mensajesAgentePdg({ manual, agente, cuenta, pedido: r.pedido, hoy: hoy(), reglas: r.piezas ? REGLA_PIEZAS : "", numeros }), 4000, 100000);
      const final = r.piezas ? await conPiezas(admin, texto, `pdg:${r.clave}`, hoyISO(), owner) : texto;
      const { error } = await admin.from("pdg_trabajos").update({ texto: final, modelo: ia }).eq("id", candado.id);
      if (error) throw new Error(error.message);
    } catch (e) {
      await admin.from("pdg_trabajos").delete().eq("id", candado.id);
      throw e;
    }
    return { rutina: r.clave, cuenta: cuenta?.nombre ?? null };
  }
  const hecha = await hacerTarea(owner, equipo || []);
  if (hecha) return hecha;
  // Los viernes desde las 17, un solo correo de María con lo que el equipo dejó en borrador en la semana.
  if (sem.dia === 5 && sem.hora >= 17) {
    const { data: ya } = await admin.from("sb_correo").select("id").eq("owner_id", owner).eq("de", MARIA).eq("asunto", ASUNTO_RESUMEN).gte("creado", sem.desde).limit(1);
    if (ya?.length) return null;
    const { data: trabajos } = await admin.from("pdg_trabajos").select("agente,pedido,texto").eq("owner_id", owner).eq("estado", "borrador").neq("texto", TRABAJANDO).gte("created_at", sem.desde).order("created_at").limit(60);
    const r = resumenSemana(trabajos || [], Object.fromEntries((equipo || []).map((a: any) => [a.clave, a.nombre])));
    if (!r) return null;
    const { error } = await admin.from("sb_correo").insert({ owner_id: owner, de: MARIA, para: "daniela", asunto: r.asunto, cuerpo: recortar(r.cuerpo, 60000) });
    if (error) throw new Error(error.message);
    return { resumen: true };
  }
  return null;
}
// Una tarea de las reuniones que un agente puede hacer solo: la hace, queda en PDG (o le llega a Daniela por correo si
// es de María) y la tarea pasa a hecha con una nota de dónde está. Mientras trabaja queda «en curso» (candado).
async function hacerTarea(owner: string, equipo: any[]) {
  const ahora = Date.now();
  await admin.from("oficina_tareas").update({ estado: "pendiente", nota: null }).eq("owner_id", owner).eq("estado", "en_curso").eq("nota", TRABAJANDO).lt("actualizada", new Date(ahora - 10 * 60000).toISOString());
  const { data: tareas } = await admin.from("oficina_tareas").select("id,tarea,responsable,vence,estado").eq("owner_id", owner).eq("estado", "pendiente")
    .order("vence", { ascending: true, nullsFirst: false }).order("creada").limit(200);
  const claves = equipo.map((a: any) => a.clave);
  const t: any = (tareas || []).find((x: any) => tareaHacible(x, claves));
  if (!t) return null;
  const quien: any = tareaHacible(t, claves);
  const { data: tomada } = await admin.from("oficina_tareas").update({ estado: "en_curso", nota: TRABAJANDO, actualizada: new Date().toISOString() }).eq("id", t.id).eq("estado", "pendiente").select("id").maybeSingle();
  if (!tomada) return null;
  try {
    let nota: string;
    if (quien.tipo === "maria") {
      const { texto } = await pensar(conBusqueda(proveedoresMaria(env)), mensajesInvestigar({ plan: PLAN_TAREAS, tarea: { encargo: t.tarea, usa: [] }, objetivo: OBJETIVO_TAREAS, hoy: hoy() }), 4000, 140000);
      const { error } = await admin.from("sb_correo").insert({ owner_id: owner, de: MARIA, para: "daniela", asunto: recortar(`Tarea hecha: ${t.tarea}`, 200), cuerpo: recortar(texto, 60000) });
      if (error) throw new Error(error.message);
      nota = "La hizo María: te la mandó por correo.";
    } else {
      const agente = equipo.find((a: any) => a.clave === quien.clave);
      const deMarketing = DE_MARKETING.includes(quien.clave);
      const [manual, numeros] = await Promise.all([manualDe(owner), deMarketing ? leerNumeros(admin, owner).catch(() => "") : Promise.resolve("")]);
      const { texto, ia } = await pensar(proveedoresAgentes(env), mensajesAgentePdg({ manual, agente, cuenta: null, pedido: pedidoDeTarea(t), hoy: hoy(), reglas: deMarketing ? REGLA_PIEZAS : "", numeros }), 4000, 100000);
      const final = deMarketing ? await conPiezas(admin, texto, `pdg:${quien.clave}`, hoyISO(), owner) : texto;
      const { error } = await admin.from("pdg_trabajos").insert({ owner_id: owner, cuenta_id: null, agente: quien.clave, pedido: recortar(pedidoDeTarea(t), 4000), texto: final, modelo: ia });
      if (error) throw new Error(error.message);
      nota = `La hizo ${agente.nombre}: está en PDG › Trabajos${/Quedó en el calendario de UP/.test(final) ? " y dejó piezas para aprobar en UP" : ""}.`;
    }
    await admin.from("oficina_tareas").update({ estado: "hecha", nota, actualizada: new Date().toISOString() }).eq("id", t.id);
    return { tarea: t.id, quien: quien.clave ?? "maria" };
  } catch (e) {
    await admin.from("oficina_tareas").update({ estado: "pendiente", nota: null }).eq("id", t.id);
    throw e;
  }
}

async function rutinas() {
  const { data } = await admin.from("pdg_agentes").select("owner_id").limit(1000);
  const duenas = [...new Set((data || []).map((x: any) => x.owner_id))] as string[];
  return Promise.all(duenas.map(o => rutina(o).catch(e => { console.error("maria-directora: la rutina falló", (e as Error).message); return { error: (e as Error).message }; })));
}

// Un paso de una misión, con candado para que dos vueltas no la tomen a la vez.
async function avanzar(id: number) {
  const ahora = new Date();
  const { data: m } = await admin.from("maria_misiones").update({ ocupada_hasta: new Date(ahora.getTime() + 5 * 60000).toISOString() })
    .eq("id", id).in("estado", ACTIVAS).or(`ocupada_hasta.is.null,ocupada_hasta.lt.${ahora.toISOString()}`).select("*").maybeSingle();
  if (!m) return { id, ocupada: true };
  let cambios: any = {};
  try {
    cambios = m.estado === "planificando" ? await planificar(m) : m.estado === "trabajando" ? await trabajar(m) : await cerrar(m);
    if (cambios.plan) cambios.plan = { ...cambios.plan, fallas: 0 };
  } catch (e) {
    // Si la IA se quedó sin cupo (del día, del minuto o sin créditos) no es una falla de la misión: espera y sigue sola.
    const sinCupo = e instanceof ErrorIA && ((e as any).info?.limite || (e as any).info?.status === 402);
    const fallas = (m.plan?.fallas ?? 0) + (sinCupo ? 0 : 1);
    const msg = e instanceof ErrorIA ? e.message : (e as Error).message;
    console.error(`maria-directora: misión ${id} falló (${fallas}): ${msg}`);
    cambios = { plan: { ...m.plan, fallas }, error: msg };
    if (fallas >= MAX_FALLAS) {
      cambios.estado = "error";
      await correo(m, `Misión: ${m.plan?.titulo ?? m.titulo ?? "sin título"} — me trabé`, `Probé ${fallas} veces y no pude seguir: ${msg}\n\nCuando lo resuelvas, tocá «Seguir» en la misión y retomo desde donde quedé.`);
    }
  }
  await admin.from("maria_misiones").update({ ...cambios, ...(cambios.error ? {} : { error: null }), ocupada_hasta: null, pasos: m.pasos + 1, actualizada: new Date().toISOString() }).eq("id", id);
  return { id, estado: cambios.estado ?? m.estado };
}

const enSegundoPlano = (tarea: Promise<unknown>) => {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(tarea); else return tarea;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }

  // Cron: un paso de cada misión activa (las dos que hace más tiempo que no avanzan).
  const secreto = req.headers.get(HEADER_SECRETO);
  if (secreto) {
    const { data: valido } = await admin.rpc("trabajador_secreto_valido", { p_secreto: secreto });
    if (valido !== true) return json({ error: "Secreto inválido." }, 401);
    const { data: activas } = await admin.from("maria_misiones").select("id").in("estado", ACTIVAS).order("actualizada").limit(2);
    // Además, la rutina semanal del equipo (una por vuelta), sin hacer esperar la respuesta.
    const [hechos, rutina] = await Promise.all([Promise.all((activas || []).map((a: any) => avanzar(a.id))), body?.esperar ? rutinas() : (enSegundoPlano(rutinas()), null)]);
    return json({ hechos, rutina });
  }

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
  const { data: u, error: eU } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true };
  if (eU || !u?.user) return json({ error: "Iniciá sesión." }, 401);
  const owner = u.user.id;

  if (body?.objetivo !== undefined) {
    const v: any = validarObjetivo(body.objetivo);
    if (!v.ok) return json({ error: v.error }, 400);
    if (!proveedoresMaria(env).length) return json({ error: "Falta configurar la IA." }, 503);
    const { data: m, error } = await admin.from("maria_misiones").insert({ owner_id: owner, objetivo: v.objetivo }).select("id,estado,objetivo,creada").single();
    if (error) return json({ error: error.message }, 500);
    await enSegundoPlano(avanzar(m.id)); // el plan sale enseguida; lo demás, de a un paso por vuelta
    return json({ mision: m });
  }

  const id = Number(body?.mision_id);
  const { data: m } = id ? await admin.from("maria_misiones").select("id,estado,indicaciones").eq("id", id).eq("owner_id", owner).maybeSingle() : { data: null };
  if (!m) return json({ error: "No encontré esa misión." }, 404);

  if (body?.indicacion) {
    const texto = recortar(body.indicacion, 2000);
    const { error } = await admin.from("maria_misiones").update({ indicaciones: [...(m.indicaciones || []), { texto, at: new Date().toISOString() }] }).eq("id", id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }
  if (body?.accion === "pausar" && ACTIVAS.includes(m.estado)) {
    await admin.from("maria_misiones").update({ estado: "pausada", actualizada: new Date().toISOString() }).eq("id", id);
    return json({ estado: "pausada" });
  }
  if (body?.accion === "seguir" && (m.estado === "pausada" || m.estado === "error")) {
    const { data: actual } = await admin.from("maria_misiones").select("plan").eq("id", id).single();
    const estado = !actual?.plan?.tareas ? "planificando" : siguienteTarea(actual.plan) ? "trabajando" : "cerrando";
    await admin.from("maria_misiones").update({ estado, error: null, plan: { ...(actual?.plan || {}), fallas: 0 }, actualizada: new Date().toISOString() }).eq("id", id);
    await enSegundoPlano(avanzar(id));
    return json({ estado });
  }
  if (body?.accion === "avanzar" && ACTIVAS.includes(m.estado)) {
    await enSegundoPlano(avanzar(id));
    return json({ ok: true });
  }
  return json({ error: "No entendí el pedido." }, 400);
});
