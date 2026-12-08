import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { validar, contexto, armarMensajes, proveedores, validarReunion, mensajesReunion, leerRespuestas, leerSolicitudes, extraerSolicitudes, validarActa, mensajesActa, leerActa, pedidosDelActa, sistemaPropuestas, leerPropuestas, separarInternas, sistemaReunionInterna, leerConversacion, MIN_TURNOS_INTERNA, conHistorial, MAX_HISTORIAL, esNegativa, primeroElRespaldo, limpiarMarcas, extraerGrupo, lineasDelGrupo, conNombres, validarGeneral, sistemaGeneral, leerGeneral, leerAclarar, sistemaChatInterno, leerChatInterno, charlaReciente, extraerCorreo, extraerMision, mensajesCorreo, MARIA_ID, extraerPiezas, avisoPiezas, textoNumeros } from "./logic.mjs";
import { ErrorIA, conRespaldo, llamarModelo } from "../_shared/ia.mjs";
import { AGENTES_UP } from "../_shared/oficina.mjs";

// Oficina: hablar con los agentes. La app manda { agente: 'up:redactor', mensajes } (charla con uno),
// { reunion: true, asistentes: [...], mensajes } (reunión: responde con { respuestas: [{ agente, texto }] }),
// { acta: true, ... } (María escribe el acta), { propuestas: true } (las propuestas del día) o { reunion_interna: id }
// (los agentes se juntan entre ellos y María escribe el acta) o { general: texto } (Daniela escribe en el chat de la
// oficina y contestan todos). Todo es laboral. Todas leen el hilo de la
// oficina (actas, tareas, pedidos y el plantel); la charla con uno lee además toda su conversación guardada con Daniela. Lee con la sesión de la dueña (RLS, nunca con permisos de servicio).
// Lo que escribe: los pedidos de permiso de los agentes (entran pendientes, la base no deja crearlos de otra forma,
// hasta que Daniela decide) y el acta de cada reunión con sus tareas.

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = Deno.env.toObject();
const TZ = "America/Argentina/Buenos_Aires";
const hoyLargo = () => new Intl.DateTimeFormat("es-AR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date());
// Si la IA contesta con una negativa enlatada, el mismo mensaje pasa a la IA de respaldo (la negativa no se guarda).
const sinNegativa = async (prov: any, cuerpo: any, opciones?: any) => {
  const m: any = await llamarModelo(prov, cuerpo, opciones);
  if (esNegativa(m?.content)) {
    console.error(`oficina-chat: ${prov.nombre} se negó a responder`);
    throw new ErrorIA({ status: 0, limite: null, tipo: null, esperar_s: null, detalle: "se negó a responder", mensaje: "La IA no quiso responder ese mensaje. Probá decirlo de otra forma." });
  }
  return m;
};
const hoyISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

// El hilo de la oficina: las últimas actas, las tareas abiertas y los pedidos recientes (lo leen todos).
async function leerHilo(db: any) {
  const [a, t, p, g] = await Promise.all([
    db.from("oficina_actas").select("id,fin,titulo,resumen,plan").order("fin", { ascending: false }).limit(5),
    db.from("oficina_tareas").select("tarea,area,responsable,vence,estado").neq("estado", "hecha").order("vence", { ascending: true, nullsFirst: false }).limit(12),
    db.from("oficina_solicitudes").select("agente,titulo,estado,origen,creada").order("creada", { ascending: false }).limit(10),
    equipos(db),
  ]);
  // El plantel: para que puedan convocar a una reunión a quien haga falta (Administración no conversa).
  const plantel = [...g.trabajadores, ...g.up, ...g.pdg, ...g.sistemas];
  return { actas: a.data || [], tareas: t.data || [], pedidos: p.data || [], plantel };
}

// Las tareas de los planes que tiene alguien (las suyas y, si es supervisor, las de su equipo), sin terminar.
async function tareasDe(db: any, id: string) {
  const { data } = await db.from("oficina_tareas").select("tarea,area,responsable,vence,estado").or(`responsable.eq."${id}",supervisor.eq."${id}"`).neq("estado", "hecha").order("vence", { ascending: true, nullsFirst: false }).limit(12);
  return data || [];
}

// La conversación guardada de un agente con Daniela (chat, pasillo y reuniones), de la más vieja a la más nueva. Lo que
// dice Daniela y la respuesta se guardan juntos (misma hora): el id desempata, así la pregunta queda antes que la respuesta.
async function conversacionDe(db: any, id: string) {
  const { data } = await db.from("oficina_conversacion").select("de,texto,lugar,creado").eq("agente", id).order("creado", { ascending: false }).order("id", { ascending: false }).limit(MAX_HISTORIAL);
  return (data || []).reverse();
}
async function guardarConversacion(db: any, filas: any[]) {
  if (!filas.length) return;
  const { error } = await db.from("oficina_conversacion").insert(filas.map(f => ({ ...f, texto: String(f.texto).slice(0, 4000) })));
  if (error) console.error("oficina-chat: no se pudo guardar la conversación", error.message);
}

// El chat de la oficina: los últimos mensajes (el más viejo primero).
async function ultimosGeneral(db: any) {
  const { data } = await db.from("oficina_chat_general").select("autor,texto,creado").order("creado", { ascending: false }).order("id", { ascending: false }).limit(40);
  return (data || []).reverse();
}
// Daniela escribe en el chat de la oficina: se guarda y contestan todos los agentes (también quedan guardados).
async function general(db: any, body: any) {
  const v: any = validarGeneral(body);
  if (!v.ok) return json({ error: v.error }, 400);
  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA." }, 503);
  const r0 = await db.from("oficina_chat_general").insert({ autor: "daniela", texto: v.texto });
  if (r0.error) return json({ error: r0.error.message }, 500);
  const [gente, g] = await Promise.all([equipos(db), ultimosGeneral(db)]);
  const plantel = [...gente.trabajadores, ...gente.up, ...gente.pdg, ...gente.sistemas];
  try {
    const { resultado } = await conRespaldo(primeroElRespaldo(provs, true), (prov: any) => llamarModelo(prov, { messages: [{ role: "system", content: sistemaGeneral(plantel, g, hoyLargo()) }, { role: "user", content: v.texto }], temperature: 0.8, max_tokens: 4000 }, { timeoutMs: 110000 }));
    const nombres = Object.fromEntries(plantel.map(x => [x.id, x.nombre]));
    const respuestas = leerGeneral((resultado as any)?.content, plantel.map(x => x.id)).map(r => ({ ...r, texto: conNombres(r.texto, nombres) }));
    if (respuestas.length) {
      const r = await db.from("oficina_chat_general").insert(respuestas);
      if (r.error) console.error("oficina-chat: no se pudieron guardar las respuestas del chat", r.error.message);
    }
    // Los que tienen un malentendido con Daniela le escriben por privado: queda en su charla y la app abre ese chat.
    const aclarar = leerAclarar((resultado as any)?.content, plantel.filter(x => !x.id.startsWith("sistemas:")).map(x => x.id)).map(x => ({ ...x, texto: conNombres(x.texto, nombres) }));
    await guardarConversacion(db, aclarar.map(x => ({ agente: x.agente, de: "agente", texto: x.texto, lugar: "charla" })));
    return json({ respuestas, aclarar });
  } catch (e) {
    // Lo que escribió Daniela ya quedó; si nadie contesta, se avisa.
    if (e instanceof ErrorIA) return json({ error: e.message }, 502);
    return json({ error: (e as Error).message }, 500);
  }
}

// Todo lo que un agente necesita para hablar con Daniela: su ficha con el registro, el hilo, lo último del chat de la
// oficina y la conversación guardada.
async function armarAgente(db: any, equipo: string, clave: string) {
  const id = `${equipo}:${clave}`;
  const [datos, hilo, historial, grupo] = await Promise.all([
    leerDatos(db, equipo, clave), leerHilo(db), conversacionDe(db, id), ultimosGeneral(db),
  ]);
  const c: any = contexto(equipo, clave, datos);
  // Los de marketing (PDG) y María deciden con los números reales de Daniela.
  if (c && (equipo === "pdg" || id === MARIA_ID)) c.numeros = await leerNumeros(db).catch(e => { console.error("oficina-chat: no se pudieron leer los números", (e as Error).message); return ""; });
  if (c) {
    // Lo último del chat de toda la oficina: así lo que dice acá no contradice lo que se dijo ahí.
    c.grupo = lineasDelGrupo(grupo, Object.fromEntries(hilo.plantel.map((g: any) => [g.id, g.nombre])));
  }
  return { c, hilo, historial };
}

async function leerDatos(db: any, equipo: string, clave: string) {
  const datos: any = await leerDatosBase(db, equipo, clave);
  datos.tareas = await tareasDe(db, `${equipo}:${clave}`);
  return datos;
}

// Los equipos de cada área (para que María reparta las tareas del plan entre gente real).
async function equipos(db: any) {
  const [t, p] = await Promise.all([
    db.from("trabajadores").select("clave,nombre").order("id"),
    db.from("pdg_agentes").select("clave,nombre").order("orden"),
  ]);
  return {
    trabajadores: (t.data || []).map((x: any) => ({ id: `trabajadores:${x.clave}`, nombre: x.nombre })),
    up: Object.entries(AGENTES_UP).map(([clave, def]: any) => ({ id: `up:${clave}`, nombre: def.nombre })),
    pdg: (p.data || []).map((x: any) => ({ id: `pdg:${x.clave}`, nombre: x.nombre })),
    sistemas: [{ id: "sistemas:mesa_entrada", nombre: "Mesa de entrada" }, { id: "sistemas:guardian", nombre: "Guardián de claves" }, { id: "sistemas:operador", nombre: "Operador" }],
    admin: [],
  };
}

async function leerDatosBase(db: any, equipo: string, clave: string) {
  if (equipo === "trabajadores") {
    const [t, c] = await Promise.all([
      db.from("trabajadores").select("nombre,descripcion,tipo,frecuencia,activo").eq("clave", clave).maybeSingle(),
      db.from("trabajos_corridas").select("estado,iniciado_at,duracion_ms,cantidad_resultados,error,payload").eq("trabajador", clave).order("iniciado_at", { ascending: false }).limit(10),
    ]);
    if (t.error || c.error) throw new Error((t.error || c.error).message);
    return { trabajador: t.data, corridas: c.data || [] };
  }
  if (equipo === "up") {
    if (clave === "noruega") {
      const { data, error } = await db.from("up_chequeos").select("estado,chequeos,at").order("at", { ascending: false }).limit(3);
      if (error) throw new Error(error.message);
      return { chequeos: data || [] };
    }
    const { data, error } = await db.from("up_corridas").select("estado,error,pasos,iniciado_at").order("iniciado_at", { ascending: false }).limit(15);
    if (error) throw new Error(error.message);
    const pasos = (data || []).flatMap((c: any) => (c.pasos || []).filter((p: any) => p.agente === clave).reverse()).slice(0, 20);
    // Lo que este agente le dejó pendiente a la dueña.
    const filtro: Record<string, [string, string]> = { investigador: ["falta_info", "pregunta"], revisor: ["revision", "motivo_revision"], publicador: ["aprobado", "error_publicacion"] };
    let pendientes: any[] = [];
    if (filtro[clave]) {
      const [estado, campo] = filtro[clave];
      const r = await db.from("up_piezas").select(`fecha,red,${campo}`).eq("estado", estado).gte("fecha", hoyISO()).not(campo, "is", null).order("fecha").limit(8);
      if (r.error) throw new Error(r.error.message);
      pendientes = (r.data || []).map((p: any) => ({ fecha: p.fecha, red: p.red, texto: p[campo] }));
    }
    return { pasos, pendientes };
  }
  if (clave === "femina") {
    const [a, c, h] = await Promise.all([
      db.from("pdg_agentes").select("nombre,rol,instrucciones").eq("clave", clave).maybeSingle(),
      db.from("pdg_femina_corridas").select("estado,iniciada_at,resumen,error").order("iniciada_at", { ascending: false }).limit(4),
      db.from("pdg_hallazgos").select("tipo,titulo,detalle,estado,created_at,pdg_cuentas(nombre)").order("created_at", { ascending: false }).limit(10),
    ]);
    if (a.error || c.error || h.error) throw new Error((a.error || c.error || h.error).message);
    return { agente: a.data, corridas: c.data || [], hallazgos: h.data || [] };
  }
  const [a, t] = await Promise.all([
    db.from("pdg_agentes").select("nombre,rol,instrucciones").eq("clave", clave).maybeSingle(),
    db.from("pdg_trabajos").select("estado,pedido,texto,created_at,pdg_cuentas(nombre)").eq("agente", clave).order("created_at", { ascending: false }).limit(8),
  ]);
  if (a.error || t.error) throw new Error((a.error || t.error).message);
  return { agente: a.data, trabajos: t.data || [] };
}

// Search Console (28 días), lo publicado con UP (60 días) con sus métricas y los últimos posts medidos.
async function leerNumeros(db: any) {
  const dias = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const [s, d, det, pub, met, posts] = await Promise.all([
    db.from("search_console_sitios").select("site_url,nombre"),
    db.from("search_console_dias").select("site_url,clics,impresiones,posicion").gte("fecha", dias(28)),
    db.from("search_console_detalle").select("site_url,tipo,clave,clics,impresiones").eq("tipo", "busqueda").gte("fecha", dias(28)).order("clics", { ascending: false }).limit(200),
    db.from("up_piezas").select("id,red,texto").eq("estado", "publicado").gte("fecha", dias(60)).limit(100),
    db.from("up_metricas").select("pieza_id,impresiones,reacciones,dia").gte("dia", dias(60)).order("dia").limit(500),
    db.from("metric_posts").select("plataforma,texto,metricas,publicado").order("publicado", { ascending: false }).limit(5),
  ]);
  // El detalle viene por día: se suma por búsqueda.
  const suma = new Map<string, any>();
  for (const x of det.data || []) {
    const k = `${x.site_url}|${x.clave}`;
    const a = suma.get(k) ?? { site_url: x.site_url, tipo: x.tipo, clave: x.clave, clics: 0, impresiones: 0 };
    a.clics += x.clics || 0; a.impresiones += x.impresiones || 0; suma.set(k, a);
  }
  return textoNumeros({ sitios: s.data, dias: d.data, detalle: [...suma.values()], publicadas: pub.data, metricas: met.data, posts: posts.data });
}

// Lo que el agente dejó como PIEZA va al calendario de UP, en el día pedido o el siguiente que tenga lugar para esa red.
async function guardarPiezas(db: any, piezas: any[]) {
  const guardadas: any[] = [], fallidas: any[] = [];
  for (const p of piezas) {
    const formato = p.contenido.formato;
    try {
      let lista = false;
      for (let i = 0; i < 30 && !lista; i++) {
        const fecha = new Date(Date.parse(`${p.fecha}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
        const { data: dias, error } = await db.from("up_calendario").select("id,redes,formato_instagram").eq("fecha", fecha).eq("salteado", false).limit(1);
        if (error) throw new Error(error.message);
        let dia = dias?.[0];
        if (!dia) {
          const r = await db.from("up_calendario").insert({ fecha, tema_semana: "De la oficina", tema_dia: p.tema, redes: [p.red], formato_instagram: p.red === "instagram" ? formato : "ninguno" }).select("id,redes,formato_instagram").single();
          if (r.error) throw new Error(r.error.message);
          dia = r.data;
        }
        const { data: hay, error: eH } = await db.from("up_piezas").select("id,estado,texto").eq("calendario_id", dia.id).eq("red", p.red).maybeSingle();
        if (eH) throw new Error(eH.message);
        // Si ya hay algo escrito para esa red ese día, se pasa al siguiente: lo de Daniela no se pisa.
        if (hay && (hay.texto || !["pendiente", "falta_info", "error"].includes(hay.estado))) continue;
        const cambios: any = {};
        if (!dia.redes.includes(p.red)) cambios.redes = [...dia.redes, p.red];
        if (p.red === "instagram" && dia.formato_instagram !== formato) cambios.formato_instagram = formato;
        if (Object.keys(cambios).length) {
          const r = await db.from("up_calendario").update(cambios).eq("id", dia.id);
          if (r.error) throw new Error(r.error.message);
        }
        const fila = { texto: p.texto, contenido: p.contenido, estado: "pendiente", pregunta: null, motivo_revision: null };
        const r = hay
          ? await db.from("up_piezas").update(fila).eq("id", hay.id)
          : await db.from("up_piezas").insert({ ...fila, calendario_id: dia.id, fecha, red: p.red });
        if (r.error) throw new Error(r.error.message);
        guardadas.push({ red: p.red, formato, fecha });
        lista = true;
      }
      if (!lista) fallidas.push({ red: p.red, formato, error: "no había lugar en los próximos 30 días" });
    } catch (e) {
      console.error("oficina-chat: no se pudo guardar la pieza", (e as Error).message);
      fallidas.push({ red: p.red, formato, error: (e as Error).message });
    }
  }
  return avisoPiezas(guardadas, fallidas);
}
// Saca las piezas del texto, las guarda y suma el aviso de lo que quedó de verdad.
async function conPiezas(db: any, texto: string, autor: string) {
  const { texto: sin, piezas } = extraerPiezas(texto, autor, hoyISO());
  if (!piezas.length) return texto;
  const aviso = await guardarPiezas(db, piezas);
  return [sin, aviso].filter(Boolean).join("\n\n");
}

// Guarda los pedidos de permiso (pendientes hasta que Daniela decida) y agenda las reuniones internas (esas no piden
// permiso). Devuelve lo que quedó guardado.
async function derivar(db: any, pedidos: any[], origen = "agente") {
  const { internas, solicitudes, chats } = separarInternas(pedidos);
  // Los malentendidos entre compañeros se arreglan por chat: se escribe aparte, sin hacer esperar la respuesta.
  if (chats.length) {
    const tarea = Promise.all(chats.map((x: any) => chatInterno(db, x).catch(e => console.error("oficina-chat: no se pudo armar el chat entre compañeros", (e as Error).message))));
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(tarea); else await tarea;
  }
  let guardadas: any[] = [], agendadas: any[] = [];
  if (solicitudes.length) {
    const { data, error } = await db.from("oficina_solicitudes").insert(solicitudes.map((s: any) => ({ agente: s.agente, titulo: s.titulo, detalle: s.detalle, accion: s.accion ?? null, origen }))).select("id,agente,titulo");
    if (error) console.error("oficina-chat: no se pudo guardar el pedido", error.message); else guardadas = data || [];
  }
  if (internas.length) {
    const { data, error } = await db.from("oficina_reuniones").insert(internas).select("id,convoca,tema,fecha,asistentes");
    if (error) console.error("oficina-chat: no se pudo agendar la reunión interna", error.message); else agendadas = data || [];
  }
  return { solicitudes: guardadas, internas: agendadas };
}

// El chat entre compañeros para aclarar un malentendido de trabajo: la IA lo escribe y queda guardado (oficina_momentos, tipo chat).
async function chatInterno(db: any, chat: any) {
  const provs = proveedores(env);
  if (!provs.length) return;
  const hilo = await leerHilo(db);
  const participantes = (await Promise.all(chat.agentes.map(async (aid: string) => {
    const [equipo, clave] = aid.split(":");
    return { id: aid, c: contexto(equipo, clave, await leerDatos(db, equipo, clave)) };
  }))).filter((p: any) => p.c);
  if (participantes.length < 2) return;
  const { resultado } = await conRespaldo(primeroElRespaldo(provs, true), (prov: any) => llamarModelo(prov, { messages: [{ role: "system", content: sistemaChatInterno(participantes, chat, hoyLargo()) }, { role: "user", content: "Escriban." }], temperature: 0.7, max_tokens: 1500 }, { timeoutMs: 90000 }));
  const nombres = Object.fromEntries(hilo.plantel.map((g: any) => [g.id, g.nombre]));
  const { mensajes, resumen } = leerChatInterno((resultado as any)?.content, participantes.map((p: any) => p.id));
  if (mensajes.length < 2) return;
  const hora = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const r = await db.from("oficina_momentos").insert({ agentes: participantes.map((p: any) => p.id).slice(0, 4), tipo: "chat", lugar: "por chat", hora, fecha: hoyISO(), resumen: conNombres(resumen || `Aclararon «${chat.tema}» por chat.`, nombres).slice(0, 600), charla: mensajes.map(m => ({ ...m, texto: conNombres(m.texto, nombres) })) });
  if (r.error) console.error("oficina-chat: no se pudo guardar el chat entre compañeros", r.error.message);
}

// En la reunión cada uno sigue lo último que habló a solas con Daniela.
async function sumarCharla(db: any, participantes: any[]) {
  await Promise.all(participantes.map(async (p: any) => { p.c.charla = charlaReciente(await conversacionDe(db, p.id)); }));
}

// Reunión: una sola llamada a la IA con la ficha de cada asistente; responden los que tengan algo que decir.
async function reunion(db: any, body: any) {
  const v: any = validarReunion(body);
  if (!v.ok) return json({ error: v.error }, 400);
  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA." }, 503);
  let participantes: any[], hilo: any;
  try {
    hilo = await leerHilo(db);
    participantes = (await Promise.all(v.asistentes.map(async (a: any) => ({ id: a.id, c: contexto(a.equipo, a.clave, await leerDatos(db, a.equipo, a.clave)) }))))
      .filter((p: any) => p.c);
    await sumarCharla(db, participantes);
  } catch (e) { return json({ error: `No se pudo leer la base: ${(e as Error).message}` }, 500); }
  if (!participantes.length) return json({ error: "No encontré a los asistentes." }, 404);
  try {
    const { resultado, ia } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: mensajesReunion(participantes, v.mensajes, hoyLargo(), hilo), temperature: 0.5, max_tokens: 1400 }, { timeoutMs: 90000 }));
    const respuestas = leerRespuestas((resultado as any)?.content, participantes.map((p: any) => p.id));
    if (!respuestas.length) return json({ error: "Nadie respondió. Probá preguntar de nuevo, o nombrá a alguien." }, 502);
    const { solicitudes, internas } = await derivar(db, leerSolicitudes((resultado as any)?.content, participantes.map((p: any) => p.id)), "reunion");
    // Lo que se dijeron en la reunión queda en la conversación de cada uno que habló.
    const dijo = v.mensajes.at(-1).content;
    await guardarConversacion(db, respuestas.flatMap((r: any) => [{ agente: r.agente, de: "daniela", texto: dijo, lugar: "reunion" }, { agente: r.agente, de: "agente", texto: r.texto, lugar: "reunion" }]));
    return json({ respuestas, solicitudes, internas, ia });
  } catch (e) {
    if (e instanceof ErrorIA) return json({ error: e.message }, 502);
    return json({ error: (e as Error).message }, 500);
  }
}

// Acta: María escribe el plan que salió de la reunión y queda guardado en el Archivo, con las tareas (a cargo del
// supervisor de cada área) y los pedidos para Sistemas, que esperan la aprobación de Daniela.
async function acta(db: any, body: any) {
  const v: any = validarActa(body);
  if (!v.ok) return json({ error: v.error }, 400);
  const r: any = await escribirActa(db, v);
  return r.error ? json({ error: r.error }, r.status) : json(r);
}
// María escribe el acta de una reunión ya validada (v: lo de validarActa) y la guarda con sus tareas y pedidos.
async function escribirActa(db: any, v: any) {
  const provs = proveedores(env);
  if (!provs.length) return { error: "Falta configurar la IA.", status: 503 };
  let leida: any, anterior: number | null = null;
  try {
    const [gente, hilo] = await Promise.all([equipos(db), leerHilo(db)]);
    anterior = hilo.actas[0]?.id ?? null;
    const { resultado } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: mensajesActa(v.nombres, v.mensajes, hoyISO(), hoyLargo(), gente, hilo), temperature: 0.3, max_tokens: 6000 }, { timeoutMs: 120000 }));
    leida = leerActa((resultado as any)?.content, hoyISO(), gente);
  } catch (e) {
    return { error: (e as Error).message, status: e instanceof ErrorIA ? 502 : 500 };
  }
  if (!leida) return { error: "María no pudo armar el acta. Se guarda igual la conversación.", status: 502 };
  // El acta queda enganchada a la anterior: así el Archivo se lee como un hilo.
  const plan = { decisiones: leida.decisiones, seguimiento: leida.seguimiento, tareas: leida.tareas, sistemas: leida.sistemas, calendario: leida.calendario, anterior };
  const fila = await db.from("oficina_actas").insert({ modo: v.modo, inicio: v.inicio, asistentes: v.asistentes.map((a: any) => a.id), mensajes: v.mensajes, resumen: leida.resumen, titulo: leida.titulo, plan }).select("id").single();
  if (fila.error) return { error: `No se pudo guardar el acta: ${fila.error.message}`, status: 500 };
  const actaId = fila.data.id;
  if (leida.tareas.length) {
    const t = await db.from("oficina_tareas").insert(leida.tareas.map((x: any) => ({ ...x, acta_id: actaId })));
    if (t.error) console.error("oficina-chat: no se pudieron guardar las tareas", t.error.message);
  }
  const pedidos = pedidosDelActa(leida);
  if (pedidos.length) {
    const p = await db.from("oficina_solicitudes").insert(pedidos.map((x: any) => ({ ...x, origen: "reunion" })));
    if (p.error) console.error("oficina-chat: no se pudieron guardar los pedidos a Sistemas", p.error.message);
  }
  return { id: actaId, titulo: leida.titulo, tareas: leida.tareas.length, pedidos: pedidos.length };
}

// Reunión interna: los convocados se juntan entre ellos (sin Daniela); la IA escribe la conversación y María el acta.
// Se marca en curso al empezar (así no corre dos veces) y vuelve a agendada si algo falla.
async function reunionInterna(db: any, id: number) {
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Falta la reunión." }, 400);
  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA." }, 503);
  const tomada = await db.from("oficina_reuniones").update({ estado: "en_curso" }).eq("id", id).eq("estado", "agendada").select("*").maybeSingle();
  if (tomada.error) return json({ error: tomada.error.message }, 500);
  if (!tomada.data) return json({ error: "Esa reunión ya se hizo o no existe." }, 409);
  const reunion = tomada.data;
  const volver = async (error: string, status: number) => { await db.from("oficina_reuniones").update({ estado: "agendada" }).eq("id", id); return json({ error }, status); };
  let participantes: any[], hilo: any, mensajes: any[];
  try {
    hilo = await leerHilo(db);
    participantes = (await Promise.all(reunion.asistentes.map(async (aid: string) => {
      const [equipo, clave] = aid.split(":");
      return { id: aid, c: contexto(equipo, clave, await leerDatos(db, equipo, clave)) };
    }))).filter((p: any) => p.c);
    if (participantes.length < 2) return await volver("Faltan participantes para la reunión.", 404);
    const { resultado, ia } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: [{ role: "system", content: sistemaReunionInterna(participantes, reunion, hoyLargo(), hilo) }, { role: "user", content: "Empiecen." }], temperature: 0.6, max_tokens: 8000 }, { timeoutMs: 120000 }));
    mensajes = leerConversacion((resultado as any)?.content, participantes.map((p: any) => p.id));
    if (mensajes.length < MIN_TURNOS_INTERNA) console.error(`oficina-chat: reunión interna ${id} sin conversación (${ia}): ${String((resultado as any)?.content ?? "").slice(0, 300)}`);
  } catch (e) { return await volver((e as Error).message, e instanceof ErrorIA ? 502 : 500); }
  if (mensajes.length < MIN_TURNOS_INTERNA) return await volver("La IA no armó la conversación", 502);
  const nombre = (aid: string) => participantes.find((p: any) => p.id === aid)?.c.nombre ?? aid;
  const v: any = validarActa({ asistentes: participantes.map((p: any) => p.id), nombres: participantes.map((p: any) => p.c.nombre), mensajes: mensajes.map(m => ({ de: nombre(m.agente), texto: m.texto })), modo: "interna", inicio: new Date().toISOString() });
  if (!v.ok) return await volver(v.error, 400);
  const escrita: any = await escribirActa(db, v);
  if (escrita.error) return await volver(escrita.error, escrita.status);
  await db.from("oficina_reuniones").update({ estado: "hecha", acta_id: escrita.id }).eq("id", id);
  return json({ mensajes, acta: escrita });
}

// Propuestas del día: la primera vez que Daniela abre la Oficina en el día, los equipos traen propuestas (una sola vez
// por día; si ya hay, no se repite).
async function propuestas(db: any) {
  const desde = new Date(`${hoyISO()}T00:00:00-03:00`).toISOString();
  const { data: ya } = await db.from("oficina_solicitudes").select("id").eq("origen", "propuesta").gte("creada", desde).limit(1);
  if (ya?.length) return json({ ya: true, propuestas: [] });
  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA." }, 503);
  let participantes: any[], hilo: any;
  try {
    const gente = await equipos(db);
    hilo = await leerHilo(db);
    const ids = [...gente.trabajadores, ...gente.up.filter((g: any) => ["up:noruega", "up:planificador"].includes(g.id)), ...gente.pdg].map((g: any) => g.id).slice(0, 24);
    participantes = (await Promise.all(ids.map(async (id: string) => {
      const [equipo, clave] = id.split(":");
      return { id, c: contexto(equipo, clave, await leerDatos(db, equipo, clave)) };
    }))).filter((p: any) => p.c);
  } catch (e) { return json({ error: `No se pudo leer la base: ${(e as Error).message}` }, 500); }
  try {
    const { resultado } = await conRespaldo(provs, (prov: any) => llamarModelo(prov, { messages: [{ role: "system", content: sistemaPropuestas(participantes, hoyLargo(), hilo) }, { role: "user", content: "Buen día. ¿Qué proponen hoy?" }], temperature: 0.6, max_tokens: 2500 }, { timeoutMs: 90000 }));
    const { solicitudes: guardadas, internas } = await derivar(db, leerPropuestas((resultado as any)?.content, participantes.map((p: any) => p.id)), "propuesta");
    return json({ propuestas: guardadas, internas });
  } catch (e) {
    if (e instanceof ErrorIA) return json({ error: e.message }, 502);
    return json({ error: (e as Error).message }, 500);
  }
}

// ---------- Correo de Second Brain ----------
// Lo que un agente le manda a Daniela desde una charla (bloque CORREO) llega de verdad a su bandeja.
async function mandarCorreo(db: any, de: string, correo: any) {
  const { error } = await db.from("sb_correo").insert({ de, para: "daniela", asunto: correo.asunto, cuerpo: correo.cuerpo });
  if (error) console.error("oficina-chat: no se pudo mandar el correo", error.message);
  return !error;
}
// María toma una misión desde la charla: se crea y la función maria-directora arranca el plan.
async function arrancarMision(db: any, jwt: string, objetivo: string) {
  const r = await fetch(`${env.SUPABASE_URL}/functions/v1/maria-directora`, { method: "POST", headers: { Authorization: `Bearer ${jwt}`, apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ objetivo }), signal: AbortSignal.timeout(20000) }).catch(e => ({ ok: false, statusText: (e as Error).message } as any));
  if (!r.ok) console.error("oficina-chat: no se pudo arrancar la misión", r.status ?? "", r.statusText ?? "");
  return Boolean(r.ok);
}
// { correo: id }: Daniela le escribió a un agente por el Correo; el agente contesta en el mismo hilo.
async function contestarCorreo(db: any, id: number) {
  const { data: m, error } = await db.from("sb_correo").select("*").eq("id", id).maybeSingle();
  if (error || !m) return json({ error: "No encontré ese correo." }, 404);
  if (m.de !== "daniela" || m.para === "daniela") return json({ error: "Ese correo no es para un agente." }, 400);
  const [equipo, clave] = String(m.para).split(":");
  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA." }, 503);
  const raiz = m.hilo_id ?? m.id;
  const { data: hilo } = await db.from("sb_correo").select("de,asunto,cuerpo,creado").or(`id.eq.${raiz},hilo_id.eq.${raiz}`).order("creado").limit(12);
  let c: any, hiloOficina: any;
  try { ({ c, hilo: hiloOficina } = await armarAgente(db, equipo, clave)); } catch (e) { return json({ error: `No se pudo leer la base: ${(e as Error).message}` }, 500); }
  if (!c) return json({ error: "No encontré a ese agente." }, 404);
  try {
    const { resultado } = await conRespaldo(provs, (prov: any) => sinNegativa(prov, { messages: mensajesCorreo(c, hilo || [m], hoyLargo(), hiloOficina), temperature: 0.4, max_tokens: 3500 }, { timeoutMs: 110000 }));
    const cuerpo = await conPiezas(db, extraerCorreo(limpiarMarcas((resultado as any)?.content)).texto, m.para);
    if (!cuerpo) return json({ error: "La IA no devolvió texto. Probá de nuevo." }, 502);
    const asunto = /^re:/i.test(m.asunto) ? m.asunto : `Re: ${m.asunto}`;
    const { data: r, error: eR } = await db.from("sb_correo").insert({ de: m.para, para: "daniela", asunto: asunto.slice(0, 200), cuerpo, hilo_id: raiz, mision_id: m.mision_id }).select("*").single();
    if (eR) return json({ error: eR.message }, 500);
    return json({ respuesta: r });
  } catch (e) {
    if (e instanceof ErrorIA) return json({ error: e.message }, 502);
    return json({ error: (e as Error).message }, 500);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const { data: u, error: eU } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true };
  if (eU || !u?.user) return json({ error: "Iniciá sesión." }, 401);
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${jwt}` } } });

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Cuerpo inválido." }, 400); }
  if (body?.acta) return await acta(db, body);
  if (body?.reunion) return await reunion(db, body);
  if (body?.propuestas) return await propuestas(db);
  if (body?.reunion_interna) return await reunionInterna(db, Number(body.reunion_interna));
  if (body?.general) return await general(db, body);
  if (body?.correo) return await contestarCorreo(db, Number(body.correo));
  const v: any = validar(body);
  if (!v.ok) return json({ error: v.error }, 400);
  const provs = proveedores(env);
  if (!provs.length) return json({ error: "Falta configurar la IA." }, 503);

  const id = `${v.equipo}:${v.clave}`;
  let c: any, hilo: any, historial: any;
  try { ({ c, hilo, historial } = await armarAgente(db, v.equipo, v.clave)); } catch (e) { return json({ error: `No se pudo leer la base: ${(e as Error).message}` }, 500); }
  if (!c) return json({ error: "No encontré a ese agente." }, 404);

  try {
    const { resultado, ia } = await conRespaldo(provs, (prov: any) => sinNegativa(prov, { messages: armarMensajes(c, conHistorial(historial, v.mensajes), hoyLargo(), hilo), temperature: 0.4, max_tokens: 6000 }, { timeoutMs: 110000 }));
    const { texto: sinCorreo, correo } = extraerCorreo(limpiarMarcas((resultado as any)?.content));
    const { texto: sinMision, mision } = id === MARIA_ID ? extraerMision(sinCorreo) : { texto: sinCorreo, mision: null };
    const { texto: sinGrupo, grupo } = extraerGrupo(sinMision);
    const correoMandado = correo ? await mandarCorreo(db, id, correo) : false;
    const misionArrancada = mision ? await arrancarMision(db, jwt, mision) : false;
    const { texto: sinPedidos, solicitudes: pedidos } = extraerSolicitudes(sinGrupo, id);
    const texto = sinPedidos ? await conPiezas(db, sinPedidos, id) : sinPedidos;
    if (!texto) return json({ error: "La IA no devolvió texto. Probá de nuevo." }, 502);
    // Lo que dijo que publicaba en el chat de la oficina, se publica de verdad, con su nombre.
    if (grupo.length) {
      const r = await db.from("oficina_chat_general").insert(grupo.map(t => ({ autor: id, texto: t })));
      if (r.error) console.error("oficina-chat: no se pudo publicar en el chat de la oficina", r.error.message);
    }
    await guardarConversacion(db, [{ agente: id, de: "daniela", texto: v.mensajes.at(-1).content, lugar: v.lugar }, { agente: id, de: "agente", texto, lugar: v.lugar }]);
    const { solicitudes, internas } = await derivar(db, pedidos);
    return json({ texto, solicitudes, internas, ia, grupo, correo: correoMandado ? correo.asunto : null, mision: misionArrancada ? mision : null });
  } catch (e) {
    if (e instanceof ErrorIA) return json({ error: e.message }, 502);
    return json({ error: (e as Error).message }, 500);
  }
});
