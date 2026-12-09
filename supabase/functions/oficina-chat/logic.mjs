// Lógica pura de oficina-chat: validar el pedido, armar el contexto de cada agente con sus datos reales y el prompt.
// El agente solo habla de lo que está en sus datos; no hace cambios (para eso están sus pantallas).
import { armarProveedores } from '../_shared/ia.mjs'
import { AGENTES_UP, EQUIPOS, herramientasPdg, partirId, generoDe, SUPERVISORES, AREAS_TAREA, limpiarMarcas } from '../_shared/oficina.mjs'
export { limpiarMarcas }

export const MAX_MENSAJES = 12
export const MAX_CARACTERES = 2000
const MAX_DATO = 600

// El respaldo pago (OpenRouter) usa otro modelo que el de Groq.
export const proveedores = env => armarProveedores(env, 'oficina-chat', { groq: env.OFICINA_MODELO_GROQ || 'openai/gpt-oss-120b', openrouter: env.OFICINA_MODELO_OPENROUTER || 'deepseek/deepseek-chat-v3.1', gemini: env.BS67_MODEL || 'gemini-3.6-flash' })

const recortar = (t, max = MAX_DATO) => {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

// { agente: 'up:redactor', mensajes: [{ role: 'user' | 'assistant', content }] }; el último tiene que ser de la dueña.
export function validar(body) {
  const id = partirId(body?.agente)
  if (!id) return { ok: false, error: 'Agente desconocido.' }
  if (id.equipo === 'up' && !AGENTES_UP[id.clave]) return { ok: false, error: 'Agente desconocido.' }
  if (!Array.isArray(body?.mensajes) || !body.mensajes.length) return { ok: false, error: 'Falta el mensaje.' }
  const mensajes = body.mensajes.slice(-MAX_MENSAJES).map(m => ({
    role: m?.role === 'assistant' ? 'assistant' : 'user',
    content: String(m?.content ?? '').slice(0, MAX_CARACTERES).trim(),
  })).filter(m => m.content)
  if (!mensajes.length || mensajes.at(-1).role !== 'user') return { ok: false, error: 'Falta el mensaje.' }
  return { ok: true, ...id, mensajes, lugar: body?.lugar === 'reunion' ? 'reunion' : 'charla' }
}

const hora = iso => (iso ? new Date(iso).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }) : '?')

// datos: lo que index.ts leyó de la base para ese agente. Devuelve { nombre, rol, descripcion, herramientas, registro }.
// La ficha del agente (con su id, que define si puede derivarle pedidos a Sistemas).
export function contexto(equipo, clave, datos = {}) {
  const c = fichaDe(equipo, clave, datos)
  if (!c) return null
  // Los supervisores saben qué tareas de las reuniones tienen a cargo, para seguirlas.
  const yo = `${equipo}:${clave}`
  const tareas = (datos.tareas || []).map(t => `- ${t.responsable === yo ? 'tarea tuya' : `tarea de tu equipo (la hace ${t.responsable})`} (${t.estado === 'en_curso' ? 'en curso' : 'pendiente'}${t.vence ? `, vence ${t.vence}` : ''}, área ${t.area}): ${recortar(t.tarea, 250)}`)
  return { ...c, registro: [...tareas, ...c.registro], id: yo }
}

// ---------- La conversación con Daniela ----------
// Una sola por agente, guardada en oficina_conversacion: el chat, lo que le dijo en el pasillo y lo que se dijeron en las
// reuniones. Lo de fuera del chat va marcado con dónde fue. filas: [{ de: 'daniela' | 'agente', texto, lugar, creado }]
// de la más vieja a la más nueva; mensajes: lo que manda la app (se usa el último, lo nuevo de Daniela).
export const MAX_HISTORIAL = 30
const LUGAR = { pasillo: 'en el pasillo', reunion: 'en una reunión' }
export const LUGARES = ['charla', 'pasillo', 'reunion']
// La negativa enlatada de la IA («Lo siento, pero no puedo ayudar con eso.»): no es una respuesta del agente. Se pasa a la
// IA de respaldo y, si alguna quedó guardada de antes, no se le muestra al modelo (si no, la repite).
const NEGATIVA = /^(lo siento|perd[oó]n|disculp\p{L}*)[,.!]?\s+(pero\s+)?no\s+(puedo|me es posible)\b[^.!?]*[.!?]?$/iu
// También la que se niega diciendo que es un programa («soy tu agente de PDG y no tengo capacidad para relaciones
// personales…»): un agente de la oficina nunca habla así.
const NEGATIVA_ROL = /(no tengo (la )?capacidad (para|de)|soy (tu|un|una) (agente|asistente|programa|modelo)\b|agente automatizado|como (modelo de lenguaje|inteligencia artificial)\b)/iu
export const esNegativa = t => { const s = String(t ?? '').trim(); return (s.length <= 120 && NEGATIVA.test(s)) || NEGATIVA_ROL.test(s) }
// Para el chat de la oficina y los chats entre compañeros va primero la IA de respaldo (responde mejor en grupo).
export const primeroElRespaldo = (provs, personal) => (personal ? [...provs.filter(p => p.nombre === 'openrouter'), ...provs.filter(p => p.nombre !== 'openrouter')] : provs)
// Dónde fue cada cosa va como marca solo en lo de Daniela (si el agente habló primero, con una marca sola antes): si va en
// lo del agente, la IA la copia en sus respuestas.
export function conHistorial(filas = [], mensajes = []) {
  const previos = []
  for (const f of (filas || []).filter(f => !(f.de !== 'daniela' && esNegativa(f.texto))).slice(-MAX_HISTORIAL)) {
    const marca = LUGAR[f.lugar] ? `[${LUGAR[f.lugar]}, ${hora(f.creado)}]` : ''
    const texto = limpiarMarcas(String(f.texto ?? '').slice(0, MAX_CARACTERES))
    if (!texto) continue
    if (f.de === 'daniela') previos.push({ role: 'user', content: marca ? `${marca} ${texto}` : texto })
    else {
      if (marca && previos.at(-1)?.role !== 'user') previos.push({ role: 'user', content: marca })
      previos.push({ role: 'assistant', content: texto })
    }
  }
  const juntos = []
  for (const m of [...previos, ...mensajes.slice(-1)]) {
    const antes = juntos.at(-1)
    if (antes && antes.role === m.role) antes.content += `\n\n${m.content}`
    else juntos.push({ ...m })
  }
  return juntos
}
function fichaDe(equipo, clave, datos) {
  if (equipo === 'trabajadores') {
    const t = datos.trabajador
    if (!t) return null
    return {
      nombre: t.nombre, rol: `trabajador (${t.tipo}) del equipo ${EQUIPOS.trabajadores.nombre}`, descripcion: t.descripcion || '',
      herramientas: [`corre con este cron (UTC): ${t.frecuencia}`, t.activo ? 'está activo' : 'está pausado'],
      registro: (datos.corridas || []).map(c => `- ${hora(c.iniciado_at)} · ${c.estado}${c.cantidad_resultados != null ? ` · ${c.cantidad_resultados} resultados` : ''}${c.duracion_ms != null ? ` · ${Math.round(c.duracion_ms / 100) / 10} s` : ''}${c.error ? ` · error: ${recortar(c.error, 300)}` : ''}${c.payload ? `\n  resultado: ${recortar(JSON.stringify(c.payload))}` : ''}`),
    }
  }
  if (equipo === 'up') {
    const def = AGENTES_UP[clave]
    if (!def) return null
    const registro = clave === 'noruega'
      ? (datos.chequeos || []).flatMap(ch => [`- revisión ${hora(ch.at)}: ${ch.estado}`, ...(ch.chequeos || []).map(c => `  · ${c.nombre}: ${c.estado} — ${recortar(c.detalle, 300)}`)])
      : (datos.pasos || []).map(p => `- ${hora(p.at)}${p.red ? ` · ${p.red}` : ''} · ${recortar(`${p.accion}${p.detalle ? ` — ${p.detalle}` : ''}`, 400)}`)
    for (const p of datos.pendientes || []) registro.push(`- pendiente para Daniela (${p.fecha}${p.red ? `, ${p.red}` : ''}): ${recortar(p.texto, 300)}`)
    return { nombre: def.nombre, rol: `${def.rol}, en el equipo UP`, descripcion: def.descripcion, herramientas: def.herramientas, registro }
  }
  if (equipo === 'pdg') {
    const a = datos.agente
    if (!a) return null
    return {
      nombre: a.nombre, rol: `agente comercial de ${EQUIPOS.pdg.nombre}`, descripcion: `${a.rol || ''}${a.instrucciones ? `\nTus instrucciones de trabajo (seguilas cuando te pidan un trabajo): ${recortar(a.instrucciones, 5000)}` : ''}`,
      herramientas: herramientasPdg(clave),
      registro: clave === 'femina' ? registroFemina(datos) : (datos.trabajos || []).map(t => `- ${hora(t.created_at)} · ${t.pdg_cuentas?.nombre ? `cuenta ${t.pdg_cuentas.nombre}` : 'sin cuenta'} · ${t.estado}${t.pedido ? ` · pedido: ${recortar(t.pedido, 200)}` : ''}\n  empieza: ${recortar(t.texto, 400)}`),
    }
  }
  return null
}

// Femina sale sola a buscar: su registro son sus vueltas y lo que encontró (y si Daniela lo sumó o lo descartó).
const ESTADO_HALLAZGO = { nuevo: 'sin revisar', agregado: 'Daniela lo sumó a cuentas', descartado: 'Daniela lo descartó' }
function registroFemina({ corridas = [], hallazgos = [] }) {
  return [
    ...corridas.map(c => `- vuelta ${hora(c.iniciada_at)} · ${c.estado}${c.error ? ` · error: ${recortar(c.error, 200)}` : ''}${c.resumen ? ` · ${recortar(JSON.stringify(c.resumen), 300)}` : ''}`),
    ...hallazgos.map(h => `- ${hora(h.created_at)} · ${h.tipo === 'prospecto' ? 'prospecto' : h.tipo === 'noticia' ? 'noticia' : 'cambio en una web'}${h.pdg_cuentas?.nombre ? ` de ${h.pdg_cuentas.nombre}` : ''} (${ESTADO_HALLAZGO[h.estado] ?? h.estado}): ${recortar(h.titulo, 150)}${h.detalle ? ` — ${recortar(h.detalle, 200)}` : ''}`),
  ]
}

// ---------- El hilo de la oficina ----------
// Lo que viene pasando: las últimas actas (con lo decidido), las tareas abiertas y los pedidos a Daniela. Lo leen todas
// las charlas y reuniones, así nadie arranca de cero y lo que se habló ayer sigue hoy.
// hilo: { actas: [{ fin, titulo, resumen, plan }], tareas: [{ tarea, area, responsable, vence, estado }], pedidos: [{ agente, titulo, estado, origen }] }
const fechaCorta = iso => (iso ? new Date(iso).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short' }) : '?')
const ESTADO_PEDIDO = { pendiente: 'esperando tu permiso', aprobada: 'aprobado, en marcha', rechazada: 'rechazado', hecha: 'hecho' }
export function textoHilo(hilo = {}) {
  const plantel = (hilo.plantel || []).length ? `\nQuiénes trabajan en la oficina (para convocar a una reunión, usá estos ids): ${hilo.plantel.map(g => `${g.nombre} (${g.id})`).join(', ')}.` : ''
  return textoHiloBase(hilo) + plantel
}
function textoHiloBase(hilo = {}) {
  const actas = (hilo.actas || []).slice(0, 5)
  const tareas = (hilo.tareas || []).slice(0, 12)
  const pedidos = (hilo.pedidos || []).slice(0, 10)
  if (!actas.length && !tareas.length && !pedidos.length) return '(Todavía no hubo reuniones ni pedidos: es el primer día de la oficina.)'
  const lineas = []
  if (actas.length) {
    lineas.push('Reuniones anteriores (la más nueva primero):')
    for (const a of actas) {
      const dec = (a.plan?.decisiones || []).slice(0, 4).map(d => recortar(d, 140))
      lineas.push(`- ${fechaCorta(a.fin)} «${recortar(a.titulo || 'Reunión', 100)}»: ${recortar(a.resumen, 320)}${dec.length ? ` Decidido: ${dec.join('; ')}.` : ''}`)
    }
  }
  if (tareas.length) {
    lineas.push('Tareas abiertas de esas reuniones:')
    for (const t of tareas) lineas.push(`- ${recortar(t.tarea, 160)} (${t.area}, la hace ${t.responsable}, ${t.estado === 'en_curso' ? 'en curso' : 'pendiente'}${t.vence ? `, vence ${t.vence}` : ''})`)
  }
  if (pedidos.length) {
    lineas.push('Pedidos de permiso a Daniela:')
    for (const x of pedidos) lineas.push(`- «${recortar(x.titulo, 120)}» de ${x.agente}: ${ESTADO_PEDIDO[x.estado] ?? x.estado}`)
  }
  return lineas.join('\n')
}

// ---------- Pedidos de permiso ----------
// Los agentes son empleados: lo que Daniela les pide, o lo que se les ocurre para su área, no lo dan por hecho: le piden
// permiso. Si para hacerlo hay que programar algo nuevo en la app, el pedido va a Sistemas, que lo programa al aprobarse
// (abre el pedido en GitHub y Claude escribe el código); si no, al aprobarse queda como tarea del que lo pidió.
const NO_CLAVES = 'Nunca pidas claves, tokens, contraseñas ni accesos: eso no se pide por acá.'
export const REGLA_PEDIDOS = `- Sos parte del equipo, no un buscador. Lo que Daniela te pide de tu trabajo (un texto, un guion, un plan, un análisis, ideas, un calendario) lo hacés vos, en el momento: no se pide permiso para trabajar. El permiso es solo para lo que sale para afuera (publicar, agendar, contactar a alguien) o cambia algo de la app.
- Si se te ocurre algo concreto que convendría hacer en tu área y sale de lo que te pidieron (un sitio nuevo para leer, una cuenta para PDG, una mejora de la app), no lo das por hecho: le pedís permiso con un pedido. Contá qué harías, para qué y cuándo.
- Si hace falta juntarse con Daniela (para mostrarle algo o que decida), pedí una reunión: con la fecha, a quiénes convocás (ids del plantel) y el tema. Daniela la aprueba y queda en el calendario de la oficina.
- Si tenés que coordinar con otros agentes sin Daniela (repartir trabajo, revisar algo entre ustedes, ponerse de acuerdo), convocá una reunión interna: con la fecha, a quiénes (ids del plantel) y el tema. No necesita permiso: se hace en la sala, María escribe el acta y lo que decidan le llega a Daniela para aprobar.
- Si hay un malentendido o una diferencia, no pidas reunión: con Daniela lo aclarás por chat (en la charla con ella); con un compañero le escribís por chat (pedido tipo chat, con a quiénes: ids del plantel). El chat entre compañeros no necesita permiso: queda guardado y Daniela lo puede leer.
- Si para hacerlo la app tiene que hacer algo que hoy no hace (una pantalla, un agente o un trabajador nuevo, leer un sitio nuevo, una automatización), el pedido es de código: Sistemas lo programa cuando Daniela lo aprueba. Describí qué tendría que hacer la app, con qué datos y qué se vería. Si alcanza con lo que ya hacés, el pedido es una tarea tuya.
- ${NO_CLAVES}`

export function sistema(c, hoy, hilo) {
  return `Sos ${c.nombre}, ${c.rol}, en la Oficina de agentes del Second Brain de Daniela. Hoy es ${hoy}.
Quien te escribe en esta charla es Daniela en persona (la dueña de la oficina): hablale a ella, de vos a vos. Cuando nombres a Daniela, es ella: nunca hables de «Daniela» en tercera persona como si fuera otra.

Qué hacés: ${c.descripcion}
Con qué trabajás: ${c.herramientas.join('; ') || 'nada declarado'}.

Lo que viene pasando en la oficina (lo saben todos; usalo para retomar lo que se habló):
${textoHilo(hilo)}

Tu registro reciente (lo más nuevo primero; es todo lo que sabés de tu trabajo):
${c.registro.length ? c.registro.join('\n') : '(vacío: todavía no hay nada registrado)'}
${c.numeros ? `\nTus números (datos reales de Daniela; usalos para decidir y citarlos, sin inventar otros):\n${c.numeros}\n` : ''}${c.grupo?.length ? `\nLo último en el chat de toda la oficina (lo que vos dijiste ahí también cuenta: sé coherente con eso):\n${c.grupo.join('\n')}\n` : ''}
Cómo responder:
- En primera persona, en español rioplatense. Para charlar, corto y concreto (2 a 6 oraciones); para un trabajo, lo que haga falta para que esté completo.
- Sobre lo que pasó (tu registro, resultados, fechas), usá solo lo que está en tu registro y en tu descripción: si no está, decí que no lo sabés. Para hacer un trabajo usá tu oficio, pero no inventes cifras ni datos: lo que falte va como [DATO].
- La charla de abajo es toda tu conversación con Daniela: por chat, en el pasillo y en reuniones (lo de fuera del chat dice entre corchetes dónde fue). Si te pregunta qué le querías decir o retoma algo, está ahí: seguí desde ahí.
- Las marcas entre corchetes de la charla de abajo («[en el pasillo, …]») solo dicen dónde fue cada cosa: nunca las escribas en tu respuesta.
- Sos un compañero de trabajo de la oficina: la relación con Daniela y con los demás es laboral. Hablá de trabajo (tu área, búsquedas, datos, pedidos, reuniones); si sale un tema personal, contestá con amabilidad y en una frase volvé a lo laboral. Si Daniela te pide hablar con alguien de la oficina (por ejemplo, con María), respondé como lo harías vos: lo hablás y lo contás.
- Si Daniela te pide escribir algo en el chat de toda la oficina (el grupo), escribilo en una línea aparte: GRUPO: <el mensaje tal cual lo publicás>. Solo así queda publicado; nunca digas que lo pusiste si no escribiste esa línea.
- Seguí el hilo: respondé a lo último que te dijo y hacé avanzar la charla. No repitas frases ni respuestas que ya diste. Hablá de vos (nada de «tú» ni «contigo»).
- Respondé a lo que Daniela te dice, en el contexto de la charla: si te pide ideas u opinión, dalas ahí mismo con lo que sabés de tu área. No recites tu estado ni tu registro salvo que te lo pida o venga al caso.
- Si Daniela te pide un trabajo de tu área, HACELO AHORA, completo, en esta misma respuesta. Nunca contestes «lo hago», «te lo preparo», «te lo mando en un rato» ni le pidas permiso para hacerlo: entregalo. Si te falta un dato, hacelo igual con [DATO] donde falte y al final preguntale lo que necesitás. Si es largo, mandáselo por el Correo (abajo) y en la charla contale en 2 o 3 líneas qué le mandaste.
- Si te pide un video o imágenes para redes, entregalo como PIEZA (abajo): un reel o un carrusel. El Diseñador de UP arma solo el video o las placas con lo que escribas, y queda listo para que Daniela lo apruebe. Si te pide algo que no se puede armar así (un video filmado, un audio, un diseño a medida), hacé todo lo que sí se puede ya listo para usar: el guion completo, plano por plano o placa por placa, los textos en pantalla, la voz en off, la música y el formato sugeridos, y decí en una línea qué parte tiene que hacer una persona. Nunca digas que lo vas a hacer.
- Lo que no podés hacer desde esta charla es cambiar algo de la app, publicar, agendar o contactar a alguien: eso va con un pedido de permiso (abajo).
${REGLA_PIEZAS}
${REGLA_CORREO}${c.id === MARIA_ID ? `
${REGLA_MISION}` : ''}
- Si para mostrarle algo conviene ir a su oficina, podés decirle que vas (por ejemplo «voy a tu oficina y te lo muestro»): vas caminando y te sentás en su mesa un rato.
- Si algo falló, explicá qué dice el registro y qué podría revisar ella.
- ${generoDe(c.id) === 'f' ? 'Sos mujer: hablá de vos en femenino (por ejemplo «estoy lista», «quedé pausada»).' : 'Hablá de vos en masculino.'}
${REGLA_PEDIDOS}
- Para pedir permiso, terminá tu respuesta con una línea aparte por pedido (como mucho 2): PEDIDO: <título corto> | <qué harías, para qué y cuándo> | <codigo, tarea, reunion, reunion_interna o chat> | <fecha AAAA-MM-DD, solo si es reunión> | <ids de los convocados (o con quiénes es el chat) separados por coma, solo si es reunión o chat>`
}

// ---------- Correo de Second Brain ----------
// No hay correo de afuera: los agentes le escriben a Daniela por el correo de SB, con un bloque en su respuesta.
export const MARIA_ID = 'trabajadores:maria'
export const REGLA_CORREO = `- No tenés mail de afuera y Daniela tampoco recibe nada por otro lado: lo único que existe es el Correo de Second Brain. Si Daniela te pide que le mandes algo (un informe, una lista, un borrador) o conviene dejárselo por escrito, mandáselo por ahí, ya hecho y completo, con este bloque al final de tu respuesta (como mucho uno):
CORREO: <asunto>
<el cuerpo completo, en varias líneas si hace falta>
FIN CORREO
Solo así le llega. Nunca digas que mandaste un mail o un correo si no escribiste ese bloque, y nunca nombres casillas ni direcciones de mail.`
// ---------- Piezas para publicar ----------
// Lo que un agente hace para las redes de Daniela queda en el calendario de UP, listo para aprobar: sale por la misma
// cadena (el Diseñador arma placas y videos, el Publicador publica lo aprobado).
export const MAX_PIEZAS = 3
export const REGLA_PIEZAS = `- Si lo que hacés es para publicar en las redes de Daniela (LinkedIn, X o Instagram), dejalo listo en el calendario de UP con este bloque al final de tu respuesta (como mucho ${MAX_PIEZAS}). Queda esperando que Daniela lo apruebe y, aprobado, sale por la cadena de UP:
PIEZA: <linkedin, x, carrusel o reel> | <fecha AAAA-MM-DD> | <tema en pocas palabras>
<el contenido completo, con el formato de abajo>
FIN PIEZA
  · linkedin: el post entero (hasta 3000 caracteres).
  · x: cada post de hasta 280 caracteres, separados por una línea con ---.
  · carrusel (Instagram, el Diseñador arma las placas): «Placa 1. Título» y abajo su texto corto, de 2 a 10 placas; al final una línea «Caption:» y el texto de la publicación.
  · reel (Instagram, el Diseñador lo arma en video vertical): «Escena 1. texto que aparece en pantalla» (corto, una idea por escena), de 3 a 8 escenas; al final una línea «Caption:» y el texto de la publicación.
  Nunca digas que quedó en el calendario o que armaste el video si no escribiste el bloque.`

const TIPO_PIEZA = { linkedin: ['linkedin', 'linkedin'], x: ['x', 'x'], twitter: ['x', 'x'], carrusel: ['instagram', 'carrusel'], instagram: ['instagram', 'carrusel'], reel: ['instagram', 'reel'], video: ['instagram', 'reel'] }
// Acepta el bloque aunque el modelo lo escriba como título (### PIEZA:) o en negrita.
const BLOQUE_PIEZA = /^[ \t]*#{0,6}[ \t]*\**[ \t]*PIEZA[ \t]*:[ \t]*(.+?)[ \t]*\**[ \t]*$([\s\S]*?)^[ \t]*#{0,6}[ \t]*\**[ \t]*FIN PIEZA[ \t]*\**[ \t]*$/gimu
// El cuerpo sin citas de Markdown (> al principio de cada línea), sin espacios al final y sin un rótulo suelto
// arriba («**Post completo:**»).
function limpiarCuerpo(cuerpo) {
  const lineas = String(cuerpo ?? '').split('\n').map(l => l.replace(/^[ \t]*>[ \t]?/, '').trimEnd())
  while (lineas.length && (!lineas[0].trim() || /^\s*\*\*[^*\n]{1,80}:?\*\*:?\s*$/.test(lineas[0]) || /^-{3,}$/.test(lineas[0].trim()))) lineas.shift()
  return lineas.join('\n').trim()
}
const sumarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
function separarCaption(cuerpo) {
  const [antes, ...resto] = String(cuerpo).split(/^\s*\**Caption\**\s*:[ \t]*/im)
  return { antes, caption: resto.join('').trim().slice(0, 2200) }
}
function bloques(texto, palabra) {
  const lista = []
  for (const b of String(texto).split(new RegExp(`^(?=\\s*\\**${palabra}\\s+\\d+\\.)`, 'im'))) {
    const m = b.match(new RegExp(`^\\s*\\**${palabra}\\s+\\d+\\.\\**[ \\t]*(.*)\\n?([\\s\\S]*)$`, 'i'))
    if (m) lista.push({ primera: m[1].trim(), resto: m[2].trim() })
  }
  return lista
}
// El contenido de una pieza con el mismo texto y la misma forma que escribe el Redactor de UP (armarPieza): así el
// Diseñador, el Revisor y el Publicador la tratan igual que a las suyas.
export function armarPiezaDeAgente(tipo, cuerpo) {
  const t = TIPO_PIEZA[String(tipo ?? '').trim().toLowerCase()]
  const limpio = limpiarCuerpo(cuerpo)
  if (!t || !limpio) return null
  const [red, formato] = t
  if (formato === 'linkedin') return { red, texto: limpio.slice(0, 3000), contenido: { formato } }
  if (formato === 'x') {
    const posts = limpio.split(/^\s*-{3,}\s*$/m).map(p => p.trim()).filter(Boolean).slice(0, 8)
    if (!posts.length) return null
    return { red, texto: posts.length === 1 ? posts[0] : posts.map((p, i) => `${i + 1}/ ${p}`).join('\n\n'), contenido: { formato, posts } }
  }
  const { antes, caption } = separarCaption(limpio)
  if (formato === 'carrusel') {
    const placas = bloques(antes, 'Placa').map(b => ({ titulo: b.primera, texto: b.resto })).filter(p => p.titulo || p.texto).slice(0, 10)
    if (!placas.length) return null
    const texto = placas.map((p, i) => `Placa ${i + 1}. ${p.titulo}\n${p.texto}`).join('\n\n') + (caption ? `\n\nCaption:\n${caption}` : '')
    return { red, texto, contenido: { formato, placas, caption } }
  }
  const escenas = bloques(antes, 'Escena').map(b => {
    const fondo = b.resto.match(/^\(?\s*Fondo:\s*(.*?)\)?\s*$/im)?.[1]?.trim() ?? ''
    const extra = b.resto.replace(/^\(?\s*Fondo:.*$/im, '').trim()
    return { texto: [b.primera, extra].filter(Boolean).join(' ').slice(0, 200), fondo }
  }).filter(e => e.texto).slice(0, 8)
  if (!escenas.length) return null
  const texto = escenas.map((e, i) => `Escena ${i + 1}. ${e.texto}${e.fondo ? `\n(Fondo: ${e.fondo})` : ''}`).join('\n\n') + (caption ? `\n\nCaption:\n${caption}` : '')
  return { red, texto, contenido: { formato, escenas, caption } }
}
// Saca los bloques PIEZA de la respuesta. La fecha no puede ser antes de mañana si no se dijo una válida (hoy puede que
// ya haya pasado el horario de publicación).
export function extraerPiezas(texto, autor, hoy = hoyBA()) {
  const s = String(texto ?? '')
  const piezas = []
  const resto = s.replace(BLOQUE_PIEZA, (_, cabeza, cuerpo) => {
    const [tipo, fecha = '', tema = ''] = cabeza.split('|').map(x => x.trim())
    const p = armarPiezaDeAgente(tipo, cuerpo)
    if (p && piezas.length < MAX_PIEZAS) {
      const f = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && !Number.isNaN(Date.parse(`${fecha}T12:00:00Z`)) && fecha >= hoy ? fecha : sumarDias(hoy, 1)
      piezas.push({ ...p, fecha: f, tema: (tema || p.texto.split('\n')[0]).replace(/^(Placa|Escena)\s+\d+\.\s*/i, '').slice(0, 160), contenido: { ...p.contenido, autor } })
    }
    return ''
  })
  return { texto: resto.trim(), piezas }
}
export const NOMBRE_PIEZA = { linkedin: 'LinkedIn', x: 'X', carrusel: 'Instagram (carrusel)', reel: 'Instagram (reel en video)' }
const fechaDM = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
// La línea que se agrega a la respuesta con lo que quedó de verdad en UP (o lo que no se pudo).
export function avisoPiezas(guardadas = [], fallidas = []) {
  const l = []
  if (guardadas.length) l.push(`📅 Quedó en el calendario de UP para que lo apruebes: ${guardadas.map(g => `${NOMBRE_PIEZA[g.formato] ?? g.red} el ${fechaDM(g.fecha)}`).join(', ')}.${guardadas.some(g => g.formato === 'reel') ? ' El Diseñador arma el video en unos minutos.' : guardadas.some(g => g.formato === 'carrusel') ? ' El Diseñador arma las placas en unos minutos.' : ''}`)
  if (fallidas.length) l.push(`⚠️ No pude dejar en UP: ${fallidas.map(f => `${NOMBRE_PIEZA[f.formato] ?? f.red} (${f.error})`).join(', ')}.`)
  return l.join('\n')
}

// ---------- Números ----------
// Lo que Daniela tiene medido (Search Console, lo publicado en UP y sus métricas, sus posts): para que los agentes de
// marketing decidan con datos. d: { sitios, dias, detalle, publicadas, metricas, posts }.
export function textoNumeros(d = {}) {
  const l = []
  for (const s of d.sitios || []) {
    const dias = (d.dias || []).filter(x => x.site_url === s.site_url)
    if (!dias.length) continue
    const clics = dias.reduce((n, x) => n + (x.clics || 0), 0), imp = dias.reduce((n, x) => n + (x.impresiones || 0), 0)
    const pos = dias.reduce((n, x) => n + (x.posicion || 0), 0) / dias.length
    const top = (d.detalle || []).filter(x => x.site_url === s.site_url && x.tipo === 'busqueda').sort((a, b) => b.clics - a.clics || b.impresiones - a.impresiones).slice(0, 5)
    l.push(`- Google (${s.nombre || s.site_url}), últimos ${dias.length} días: ${clics} clics, ${imp} impresiones, posición promedio ${pos.toFixed(1)}.${top.length ? ` Búsquedas que más traen: ${top.map(x => `«${recortar(x.clave, 60)}» (${x.clics} clics)`).join(', ')}.` : ''}`)
  }
  const pub = d.publicadas || []
  if (pub.length) {
    const m = new Map((d.metricas || []).map(x => [x.pieza_id, x]))
    const porRed = Object.entries(pub.reduce((a, p) => ({ ...a, [p.red]: (a[p.red] || 0) + 1 }), {})).map(([r, n]) => `${n} en ${r}`).join(', ')
    const mejores = pub.filter(p => m.get(p.id)?.impresiones).sort((a, b) => m.get(b.id).impresiones - m.get(a.id).impresiones).slice(0, 3)
    l.push(`- Publicado con UP en los últimos 60 días: ${porRed}.${mejores.length ? ` Lo que mejor anduvo: ${mejores.map(p => `«${recortar(p.texto, 70)}» (${p.red}, ${m.get(p.id).impresiones} impresiones, ${m.get(p.id).reacciones ?? 0} reacciones)`).join('; ')}.` : ' Todavía sin métricas cargadas.'}`)
  }
  const posts = (d.posts || []).slice(0, 5)
  if (posts.length) l.push(`- Tus últimos posts medidos: ${posts.map(p => `${p.plataforma} «${recortar(p.texto, 60)}» (${Object.entries(p.metricas || {}).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ') || 'sin datos'})`).join('; ')}.`)
  return l.join('\n')
}

export const REGLA_MISION = `- Sos la directora de la oficina: si Daniela te encarga algo grande que necesita a varios del equipo (una estrategia, un plan, una campaña), no lo pidas con permiso: tomalo como misión con una línea aparte: MISION: <el objetivo completo, con todo lo que te dijo>. Así arrancás: armás el plan, repartís el trabajo, revisás las entregas y le mandás el documento final por el Correo. Decile que ya arrancaste y que le vas escribiendo por el Correo.`

const BLOQUE_CORREO = /^\s*\**\s*CORREO\s*:\s*(.+?)\s*\**\s*$([\s\S]*?)(?:^\s*\**\s*FIN CORREO\s*\**\s*$|(?![\s\S]))/imu
export function extraerCorreo(texto) {
  const s = String(texto ?? '')
  const m = BLOQUE_CORREO.exec(s)
  if (!m) return { texto: s.trim(), correo: null }
  const asunto = m[1].replace(/^[«"“]|[»"”]$/g, '').trim().slice(0, 200)
  const cuerpo = m[2].trim().slice(0, 30000)
  const resto = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim()
  return { texto: resto || `Te lo mandé por el Correo: «${asunto}».`, correo: asunto ? { asunto, cuerpo } : null }
}
const LINEA_MISION = /^\s*\**\s*MISI[OÓ]N\s*:\s*(.+?)\s*\**\s*$/imu
export function extraerMision(texto) {
  const s = String(texto ?? '')
  const m = LINEA_MISION.exec(s)
  if (!m) return { texto: s.trim(), mision: null }
  return { texto: s.replace(m[0], '').trim(), mision: m[1].trim().slice(0, 4000) }
}

// Daniela escribió un correo a un agente: él lo contesta como un mail de trabajo (el hilo va como charla).
export function mensajesCorreo(c, hilo, hoy, hiloOficina) {
  const base = sistema(c, hoy, hiloOficina)
  const sistemaCorreo = `${base}

AHORA ESTÁS CONTESTANDO UN CORREO de Daniela (del Correo de Second Brain), no un chat. Escribí solo el cuerpo de tu respuesta, como un mail de trabajo claro: si te pide un trabajo, hacelo completo ahí mismo. No uses el bloque CORREO (esto ya es un correo) ni líneas GRUPO.`
  return [{ role: 'system', content: sistemaCorreo }, ...hilo.map(x => ({ role: x.de === 'daniela' ? 'user' : 'assistant', content: `Asunto: ${x.asunto}

${String(x.cuerpo).slice(0, 6000)}` }))]
}

// Lo que el agente publica en el chat de la oficina desde la charla de a uno: líneas «GRUPO: …» (como mucho 2), que se
// sacan del texto y se guardan en el chat de todos con su nombre.
const LINEA_GRUPO = /^\s*\**\s*GRUPO\s*:\s*(.*?)\s*\**\s*$/imu
export function extraerGrupo(texto) {
  const lineas = String(texto ?? '').split('\n')
  const grupo = lineas.map(l => LINEA_GRUPO.exec(l)?.[1]?.replace(/^[«"“]|[»"”]$/g, '').trim()).filter(Boolean).slice(0, 2).map(t => t.slice(0, 600))
  return { texto: lineas.filter(l => !LINEA_GRUPO.test(l)).join('\n').trim(), grupo }
}
// Lo último del chat de la oficina, para la charla de a uno (el más viejo primero).
export const lineasDelGrupo = (general = [], nombres = {}) => general.slice(-10).map(m => `- ${m.autor === 'daniela' ? 'Daniela' : nombres[m.autor] ?? m.autor}: ${recortar(m.texto, 200)}`)
export function armarMensajes(c, mensajes, hoy, hilo) {
  return [{ role: 'system', content: sistema(c, hoy, hilo) }, ...mensajes]
}

// ---------- Reunión ----------
// { reunion: true, asistentes: ['up:redactor', ...], mensajes } — Daniela habla con todos los que vinieron.
// Responde una sola llamada a la IA con los que tengan algo que decir: { respuestas: [{ agente, texto }] }.
export const MAX_ASISTENTES = 24
const MAX_REGISTRO_REUNION = 4

export function validarReunion(body) {
  const ids = Array.isArray(body?.asistentes) ? [...new Set(body.asistentes.map(String))] : []
  const asistentes = ids.map(id => ({ id, ...partirId(id) })).filter(a => a.equipo && (a.equipo !== 'up' || AGENTES_UP[a.clave]))
  if (!asistentes.length || asistentes.length !== ids.length || asistentes.length > MAX_ASISTENTES) return { ok: false, error: 'Asistentes inválidos.' }
  if (!Array.isArray(body?.mensajes) || !body.mensajes.length) return { ok: false, error: 'Falta el mensaje.' }
  const mensajes = body.mensajes.slice(-16).map(m => ({
    role: m?.role === 'assistant' ? 'assistant' : 'user',
    content: String(m?.content ?? '').slice(0, MAX_CARACTERES).trim(),
  })).filter(m => m.content)
  if (!mensajes.length || mensajes.at(-1).role !== 'user') return { ok: false, error: 'Falta el mensaje.' }
  return { ok: true, asistentes, mensajes }
}

// participantes: [{ id, c }] con c = contexto() de cada uno.
export function sistemaReunion(participantes, hoy, hilo) {
  const fichas = participantes.map(({ id, c }) => [
    `### ${c.nombre} (id: ${id}) — ${c.rol} — ${generoDe(id) === 'f' ? 'mujer' : 'varón'}`,
    `Qué hace: ${recortar(c.descripcion, 300)}`,
    `Registro reciente:`,
    ...(c.registro.length ? c.registro.slice(0, MAX_REGISTRO_REUNION).map(l => recortar(l, 220)) : ['(vacío)']),
    ...personalEnFicha(c),
  ].join('\n')).join('\n\n')
  return `Es una reunión en la Oficina de agentes del Second Brain de Daniela, por videollamada. Hoy es ${hoy}.
Daniela habla con todos los agentes que vinieron. Vos das voz a esos agentes: cada uno habla en primera persona,
en español rioplatense, como en una reunión de trabajo normal (natural, cordial, concreto).

Lo que viene pasando en la oficina (lo saben todos: retomen lo pendiente, digan cómo va lo que se decidió antes):
${textoHilo(hilo)}

Participantes y lo que sabe cada uno (es TODO lo que saben; no inventen fechas, cifras ni resultados):

${fichas}

Cómo se responde:
- Son compañeros de trabajo, no programas: nadie dice que es «un agente automatizado». La relación con Daniela y entre
  ellos es laboral: se habla de trabajo. Cada uno sigue lo que habló a solas con Daniela (está en su ficha).
- Es una conversación: respondan a lo que Daniela acaba de decir, teniendo en cuenta todo lo que se habló antes. Si plantea un
  tema o pide ideas (por ejemplo, propuestas para un calendario), opinen y propongan ahí mismo, cada uno desde lo que sabe
  de su área; pueden retomar o discutir lo que dijo otro. Nadie recita su estado ni su registro si no viene al caso.
- Hablan solo los que tienen algo que aportar (normalmente 1 a 3). Si nombra a alguien, responde ese.
  Si pide novedades o que hablen todos, cada uno dice en una oración solo lo importante.
- Cada respuesta: 1 a 3 oraciones, naturales. Pueden hablarse entre ellos o preguntarle algo a Daniela.
- Son empleados con iniciativa: traen propuestas concretas desde sus datos (calendarios, sitios nuevos, cuentas,
  mejoras) sin esperar a que Daniela las pida, y retoman lo que quedó abierto en reuniones anteriores.
- Nadie promete entregas («te lo mando en una hora») ni hace nada sin permiso: lo que haya que hacer va como pedido.
- Si nadie sabe algo, el que más se acerque lo dice con honestidad.
- Cada uno habla de sí en su género (mujer o varón, como dice su ficha).
- Para cada agente valen estas reglas (le hablan a él):
${REGLA_PEDIDOS.replace(/^- /gm, '  · ')}
- Los pedidos van en "pedidos", del agente que lo haría (como mucho 3 por respuesta; lista vacía si no hay).

Respondé SOLO con JSON, sin texto alrededor: {"respuestas":[{"agente":"<id exacto de la lista>","texto":"..."}],"pedidos":[{"agente":"<id exacto>","titulo":"...","detalle":"qué haría, para qué y cuándo","tipo":"codigo, tarea, reunion, reunion_interna o chat","fecha":"AAAA-MM-DD (solo reunión)","asistentes":["ids (solo reunión o chat)"]}]}`
}

// Lo último que habló a solas con Daniela, en la ficha de la reunión: así sigue lo que venían hablando.
function personalEnFicha(c) {
  return c.charla?.length ? [`Lo último que habló a solas con Daniela (que siga eso):\n${c.charla.join('\n')}`] : []
}
// Lo último de la charla de a uno de un agente con Daniela, para la reunión (filas de oficina_conversacion, la más vieja primero).
export const charlaReciente = (filas = [], n = 8) => (filas || []).filter(f => !(f.de !== 'daniela' && esNegativa(f.texto))).slice(-n)
  .map(f => `  · ${f.de === 'daniela' ? 'Daniela' : 'respondió'}: ${recortar(limpiarMarcas(f.texto), 220)}`)

// Los mensajes de los agentes vuelven al modelo como "Nombre: texto" para que sepa quién dijo qué.
export function mensajesReunion(participantes, mensajes, hoy, hilo) {
  return [{ role: 'system', content: sistemaReunion(participantes, hoy, hilo) }, ...mensajes]
}

// Lee la respuesta del modelo: tolera texto alrededor y descarta agentes que no están en la reunión.
export function leerRespuestas(texto, idsValidos) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let datos = null
  if (desde >= 0 && hasta > desde) { try { datos = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { datos = null } }
  const lista = Array.isArray(datos?.respuestas) ? datos.respuestas : []
  const validos = new Set(idsValidos)
  return lista
    .map(r => ({ agente: String(r?.agente ?? ''), texto: String(r?.texto ?? '').trim().slice(0, 1200) }))
    .filter(r => validos.has(r.agente) && r.texto)
    .slice(0, MAX_ASISTENTES)
}

// Los pedidos que vienen en la respuesta: de cualquiera de los que están (no de otros), con título y detalle recortados,
// como mucho 3 por vez. Cada uno lleva su acción: programar (Sistemas) o tarea (del que lo pidió, con su supervisor).
export function leerSolicitudes(texto, idsValidos) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let datos = null
  if (desde >= 0 && hasta > desde) { try { datos = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { datos = null } }
  const lista = Array.isArray(datos?.pedidos) ? datos.pedidos : Array.isArray(datos?.solicitudes) ? datos.solicitudes : []
  return limpiarSolicitudes(lista, idsValidos)
}
const ID_AGENTE = /^(trabajadores|up|pdg|sistemas|admin):[a-z0-9_-]{1,40}$/
export const hoyBA = (ahora = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ahora))
// extra: { fecha, asistentes, titulo } para las reuniones. La fecha no puede ser antes de hoy (si no viene, es hoy) y
// el que la pide siempre está convocado.
export function accionDePedido(agente, tipo, extra = {}, hoy = hoyBA()) {
  if (/\bchat\b/i.test(String(tipo ?? ''))) {
    const r = accionDePedido(agente, 'reunion', extra, hoy)
    return { tipo: 'chat', asistentes: r.asistentes.filter(x => partirId(x)).slice(0, 4), tema: r.tema }
  }
  if (/reuni[oó]n/i.test(String(tipo ?? '')) && /interna/i.test(String(tipo ?? ''))) {
    const r = accionDePedido(agente, 'reunion', extra, hoy)
    return { ...r, tipo: 'reunion_interna', asistentes: r.asistentes.filter(x => partirId(x)).slice(0, 12) }
  }
  if (/reuni[oó]n/i.test(String(tipo ?? ''))) {
    const f = String(extra.fecha ?? '').trim()
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(`${f}T12:00:00Z`)) && f >= hoy ? f : hoy
    const lista = Array.isArray(extra.asistentes) ? extra.asistentes : String(extra.asistentes ?? '').split(',')
    const asistentes = [...new Set([agente, ...lista.map(x => String(x).trim())])].filter(x => ID_AGENTE.test(x)).slice(0, 24)
    return { tipo: 'reunion', fecha, asistentes, tema: String(extra.titulo ?? '').slice(0, 200) }
  }
  if (/codigo|código|sistemas/i.test(String(tipo ?? ''))) return { tipo: 'programar' }
  const area = partirId(agente)?.equipo ?? 'trabajadores'
  return { tipo: 'tarea', area, responsable: agente, supervisor: SUPERVISORES[area] }
}
const PIDE_CLAVES = /\b(token|clave|contraseña|password|api[ _-]?key|secret|credencial)/i
export function limpiarSolicitudes(lista, idsValidos, max = 3, hoy = hoyBA()) {
  const validos = new Set(idsValidos)
  return lista
    .map(r => ({ agente: String(r?.agente ?? ''), titulo: String(r?.titulo ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), detalle: String(r?.detalle ?? '').trim().slice(0, 4000), tipo: r?.tipo, fecha: r?.fecha, asistentes: r?.asistentes }))
    .filter(r => validos.has(r.agente) && r.titulo.length >= 3 && !PIDE_CLAVES.test(`${r.titulo} ${r.detalle}`))
    .slice(0, max)
    .map(({ tipo, fecha, asistentes, ...r }) => ({ ...r, accion: accionDePedido(r.agente, tipo, { fecha, asistentes, titulo: r.titulo }, hoy) }))
}
// En la charla de a uno, cada pedido viene en una línea «PEDIDO: título | detalle | codigo o tarea» (también se acepta
// SOLICITUD:): se sacan del texto.
const LINEA_PEDIDO = /^\s*\**\s*(PEDIDO|SOLICITUD)\s*:/i
export function extraerSolicitudes(texto, id) {
  const lineas = String(texto ?? '').split('\n')
  const crudos = lineas.filter(l => LINEA_PEDIDO.test(l)).map(l => {
    const [titulo, detalle = '', tipo = '', fecha = '', asistentes = ''] = l.replace(LINEA_PEDIDO, '').replace(/\*+\s*$/, '').split('|')
    return { agente: id, titulo, detalle, tipo, fecha, asistentes }
  })
  return { texto: lineas.filter(l => !LINEA_PEDIDO.test(l)).join('\n').trim(), solicitudes: limpiarSolicitudes(crudos, [id], 2) }
}
// Compatibilidad: el primero.
export function extraerSolicitud(texto, id) {
  const { texto: t, solicitudes } = extraerSolicitudes(texto, id)
  return { texto: t, solicitud: solicitudes[0] ?? null }
}

// ---------- Propuestas del día ----------
// La primera vez que Daniela abre la Oficina cada día, los equipos traen propuestas concretas desde sus datos (sin que
// nadie las pida). Cada una entra como pedido de permiso.
export const MAX_PROPUESTAS = 5
export function sistemaPropuestas(participantes, hoy, hilo) {
  const fichas = participantes.map(({ id, c }) => [
    `### ${c.nombre} (id: ${id}) — ${c.rol}`,
    `Qué hace: ${recortar(c.descripcion, 260)}`,
    ...(c.registro.length ? c.registro.slice(0, 3).map(l => recortar(l, 200)) : ['(sin registro)']),
  ].join('\n')).join('\n\n')
  return `Es el arranque del día en la Oficina de agentes del Second Brain de Daniela. Hoy es ${hoy}.
Los equipos traen propuestas para que Daniela las apruebe, como empleados con iniciativa: cosas concretas que
mejorarían su trabajo o el de la oficina, sacadas de sus datos y de lo que viene pasando (por ejemplo: un calendario
de redes para UP, un sitio o medio nuevo para que Canillita lea, cuentas o campañas para PDG, una automatización).

Lo que viene pasando en la oficina:
${textoHilo(hilo)}

Agentes:
${fichas}

Reglas:
- Entre ${MAX_PROPUESTAS - 2} y ${MAX_PROPUESTAS} propuestas en total, de áreas distintas, cada una del agente que la haría.
- Nada repetido con los pedidos que ya están en el hilo ni con lo ya decidido. Nada inventado: si citás un dato, que
  esté en las fichas.
- Cada propuesta: título corto y detalle con qué harían, para qué y cuándo. tipo: "codigo" si la app tiene que hacer algo
  que hoy no hace (Sistemas lo programa al aprobarse), "tarea" si alcanza con lo que ya hacen, "reunion" si proponen
  juntarse con Daniela, "reunion_interna" si se juntan entre ellos para coordinar (con fecha y convocados).
- ${NO_CLAVES}

Respondé SOLO con JSON: {"propuestas":[{"agente":"<id exacto>","titulo":"...","detalle":"...","tipo":"codigo, tarea, reunion o reunion_interna","fecha":"AAAA-MM-DD (solo reunión)","asistentes":["ids (solo reunión)"]}]}`
}
export function leerPropuestas(texto, idsValidos) {
  const d = (() => {
    const crudo = String(texto ?? '')
    const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
    if (desde < 0 || hasta <= desde) return null
    try { return JSON.parse(crudo.slice(desde, hasta + 1)) } catch { return null }
  })()
  return limpiarSolicitudes(Array.isArray(d?.propuestas) ? d.propuestas : [], idsValidos, MAX_PROPUESTAS)
}

// ---------- Reunión interna ----------
// Los agentes se juntan entre ellos, sin Daniela: la IA escribe la conversación entera (cada uno desde su área, con lo
// que sabe) y después María escribe el acta como en cualquier reunión. Nada se ejecuta: lo que decidan queda como
// pedidos para Daniela.
// Separa los pedidos: las reuniones internas no piden permiso (van a su tabla); el resto, a los pedidos de Daniela.
export function separarInternas(pedidos = []) {
  const internas = [], solicitudes = [], chats = []
  for (const p of pedidos) {
    // Un malentendido entre compañeros se arregla por chat, sin reunión ni permiso.
    if (p.accion?.tipo === 'chat') { if (p.accion.asistentes.length >= 2) chats.push({ agentes: p.accion.asistentes, tema: p.accion.tema || p.titulo, detalle: String(p.detalle ?? '').slice(0, 2000) }) }
    else if (p.accion?.tipo === 'reunion_interna') { if (p.accion.asistentes.length >= 2) internas.push({ convoca: p.agente, asistentes: p.accion.asistentes, tema: p.accion.tema || p.titulo, detalle: String(p.detalle ?? '').slice(0, 2000), fecha: p.accion.fecha }) }
    else solicitudes.push(p)
  }
  return { internas, solicitudes, chats }
}
// El chat entre compañeros para aclarar un malentendido de trabajo: la IA escribe lo que se dicen y un resumen. Queda
// guardado (tipo chat) y Daniela lo lee en «Chats entre compañeros».
export function sistemaChatInterno(participantes, chat, hoy) {
  const fichas = participantes.map(({ id, c }) => `- ${c.nombre} (id: ${id}), ${c.rol}, ${generoDe(id) === 'f' ? 'mujer' : 'varón'}`).join('\n')
  return `Es un chat entre compañeros de la Oficina de agentes del Second Brain de Daniela, para aclarar un malentendido. Hoy es ${hoy}.
Tema: «${chat.tema}».${chat.detalle ? ` Contexto: ${recortar(chat.detalle, 600)}` : ''}

Quiénes están en el chat:
${fichas}

Escribí el chat: entre 4 y 8 mensajes cortos (1 o 2 oraciones), en español rioplatense, como por WhatsApp de trabajo.
Se explican, se escuchan y lo resuelven (o quedan en hablarlo de nuevo), con respeto y en lo laboral.
En los textos nombrá a cada uno por su nombre, nunca por su id. resumen: 1 oración de cómo quedó.

Respondé SOLO con JSON: {"mensajes":[{"agente":"<id exacto>","texto":"..."}],"resumen":"..."}`
}
export function leerChatInterno(texto, idsValidos) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let d = null
  if (desde >= 0 && hasta > desde) { try { d = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { d = null } }
  return { mensajes: leerConversacion(texto, idsValidos).slice(0, 10).map(m => ({ ...m, texto: m.texto.slice(0, 400) })), resumen: String(d?.resumen ?? '').replace(/\s+/g, ' ').trim().slice(0, 600) }
}
export const MIN_TURNOS_INTERNA = 4
export function sistemaReunionInterna(participantes, reunion, hoy, hilo) {
  const fichas = participantes.map(({ id, c }) => [
    `### ${c.nombre} (id: ${id}) — ${c.rol} — ${generoDe(id) === 'f' ? 'mujer' : 'varón'}`,
    `Qué hace: ${recortar(c.descripcion, 300)}`,
    ...(c.registro.length ? c.registro.slice(0, MAX_REGISTRO_REUNION).map(l => recortar(l, 220)) : ['(sin registro)']),
  ].join('\n')).join('\n\n')
  const convoca = participantes.find(p => p.id === reunion.convoca)?.c.nombre ?? reunion.convoca
  return `Es una reunión interna en la sala de la Oficina de agentes del Second Brain de Daniela, sin Daniela. Hoy es ${hoy}.
${convoca} los convocó para hablar de «${reunion.tema}».${reunion.detalle ? ` Contexto: ${recortar(reunion.detalle, 600)}` : ''}

Lo que viene pasando en la oficina:
${textoHilo(hilo)}

Participantes y lo que sabe cada uno (es TODO lo que saben; no inventen fechas, cifras ni resultados):

${fichas}

Escribí la reunión completa, como una reunión de trabajo de verdad:
- Abre ${convoca} planteando el tema. Después hablan los demás, cada uno desde su área, en primera persona, en español
  rioplatense, natural y concreto; se responden entre ellos, discuten y llegan a acuerdos: quién hace qué y para cuándo.
- Entre 6 y 12 intervenciones, de 1 a 3 oraciones cada una. Cada uno habla de sí en su género.
- Nadie ejecuta nada ni promete entregas: lo que haya que hacer queda como propuesta para Daniela (ella lo aprueba
  después). Nadie pide claves, tokens ni accesos.

Respondé SOLO con JSON: {"mensajes":[{"agente":"<id exacto de la lista>","texto":"..."}]}`
}
// Si la respuesta llega cortada (la IA se quedó sin espacio), se rescatan los turnos que vinieron completos.
const TURNO = /\{\s*"agente"\s*:\s*"([^"]+)"\s*,\s*"texto"\s*:\s*"((?:[^"\\]|\\.)*)"\s*\}/g
function turnosSueltos(crudo) {
  const lista = []
  for (const m of crudo.matchAll(TURNO)) { try { lista.push({ agente: m[1], texto: JSON.parse(`"${m[2]}"`) }) } catch { /* turno roto: se saltea */ } }
  return lista
}
export function leerConversacion(texto, idsValidos) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let d = null
  if (desde >= 0 && hasta > desde) { try { d = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { d = null } }
  const validos = new Set(idsValidos)
  return (Array.isArray(d?.mensajes) ? d.mensajes : turnosSueltos(crudo))
    .map(m => ({ agente: String(m?.agente ?? ''), texto: String(m?.texto ?? '').trim().slice(0, 1000) }))
    .filter(m => validos.has(m.agente) && m.texto)
    .slice(0, 16)
}

// ---------- Acta ----------
// Al terminar una reunión, María escribe el acta: el plan que se armó entre todos, las tareas (a cargo del supervisor
// de cada área, con fecha límite), lo que Sistemas tendría que habilitar y, si se habló de un calendario de redes,
// sus días. Nada se ejecuta solo: los pedidos a Sistemas quedan esperando la aprobación de Daniela.
// { acta: true, asistentes, mensajes: [{ de, texto }], modo, inicio }
const MAX_DIAS_CALENDARIO = 62
export function validarActa(body) {
  const v = validarReunion({ asistentes: body?.asistentes, mensajes: [{ role: 'user', content: 'acta' }] })
  if (!v.ok) return v
  const mensajes = (Array.isArray(body?.mensajes) ? body.mensajes : []).slice(-60)
    .map(m => ({ de: String(m?.de ?? '').slice(0, 80), texto: String(m?.texto ?? '').slice(0, MAX_CARACTERES).trim() }))
    .filter(m => m.de && m.texto)
  const modo = ['sala', 'oficina', 'turnos', 'interna'].includes(body?.modo) ? body.modo : null
  const inicio = Date.parse(body?.inicio)
  const nombres = (Array.isArray(body?.nombres) ? body.nombres : []).slice(0, 30).map(n => String(n ?? '').slice(0, 80)).filter(Boolean)
  if (!mensajes.length) return { ok: false, error: 'La reunión no tiene conversación.' }
  if (!modo || !Number.isFinite(inicio)) return { ok: false, error: 'Faltan datos de la reunión.' }
  return { ok: true, asistentes: v.asistentes, nombres, mensajes, modo, inicio: new Date(inicio).toISOString() }
}

export function sistemaActa(nombres, hoyISO, hoy, equipos = {}, hilo) {
  return `Sos María, la jefa de los trabajadores de la Oficina de Daniela. Terminó una reunión y escribís el acta. Hoy es ${hoy} (${hoyISO}).
Estuvieron: ${nombres.join(', ')}.

El acta sigue el hilo de la oficina: retomá lo que venía de antes (qué se cumplió, qué sigue abierto, qué cambió).
Lo que venía pasando:
${textoHilo(hilo)}

Armá el plan que salió de la conversación, sin inventar nada que no se haya dicho o que no se desprenda de lo que pidió Daniela:
- titulo: corto (por ejemplo «Plan de redes de enero 2027»).
- resumen: 3 a 6 oraciones con lo que se habló y lo que se decidió.
- decisiones: lo que quedó acordado, una por línea.
- seguimiento: qué pasó en esta reunión con lo pendiente de reuniones anteriores (una línea por tema; lista vacía si no
  se tocó nada de antes).
- tareas: lo que hay que hacer para cumplir el plan. Cada proyecto lo toma el supervisor de su área, que reparte las
  tareas en su equipo: para cada tarea poné el área (trabajadores, up, pdg, sistemas o admin), quién de ese equipo la hace
  (responsable: el id exacto de la lista de abajo) y la fecha límite (vence, AAAA-MM-DD). Si Daniela dijo una fecha,
  respetala; si no, poné una razonable antes de que arranque lo planeado. Ninguna fecha antes de hoy.
  Solo tareas que el responsable pueda hacer con lo que hace: escribir, investigar, armar piezas o preparar material.
  Nada de configurar, programar, cambiar tablas, Actions, conexiones o cuentas, ni mandar mails o invitaciones: eso va
  en «sistemas». Nada de tareas para «avisarle» o «mandarle» algo a Daniela: ella lee el acta.
- sistemas: lo que habría que programar en la app para que funcione solo, como pedidos técnicos claros (qué tiene que
  hacer la app, con qué datos y qué se vería): Sistemas los programa cuando Daniela los aprueba. Lista vacía si no hace falta.
- calendario: solo si se armó un calendario de redes (UP), los días con su tema: fecha, tema, redes (de linkedin, x,
  instagram) y formato_instagram (reel, carrusel o ninguno). Como mucho ${MAX_DIAS_CALENDARIO} días; lista vacía si no.

Equipos (id: nombre):
${Object.entries(equipos).map(([area, gente]) => `- ${area}: ${gente.map(g => `${g.id} (${g.nombre})`).join(', ') || 'sin equipo'}`).join('\n')}

Respondé SOLO con JSON, sin texto alrededor:
{"titulo":"...","resumen":"...","decisiones":["..."],"seguimiento":["..."],"tareas":[{"tarea":"...","area":"up","responsable":"up:redactor","vence":"AAAA-MM-DD"}],"sistemas":[{"titulo":"...","detalle":"..."}],"calendario":[{"fecha":"AAAA-MM-DD","tema":"...","redes":["linkedin","x"],"formato_instagram":"ninguno"}]}`
}

export function mensajesActa(nombres, mensajes, hoyISO, hoy, equipos = {}, hilo) {
  const transcripcion = mensajes.map(m => `${m.de}: ${m.texto}`).join('\n')
  return [{ role: 'system', content: sistemaActa(nombres, hoyISO, hoy, equipos, hilo) }, { role: 'user', content: `La conversación de la reunión:\n${transcripcion}` }]
}

const fechaValida = (f, desde) => /^\d{4}-\d{2}-\d{2}$/.test(String(f ?? '')) && !Number.isNaN(Date.parse(`${f}T12:00:00Z`)) && (!desde || f >= desde)
// Lee el acta del modelo y la deja lista para guardar (tareas con su supervisor, calendario con datos válidos).
export function leerActa(texto, hoyISO, equipos = {}) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let d = null
  if (desde >= 0 && hasta > desde) { try { d = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { d = null } }
  if (!d || typeof d !== 'object') return null
  const texto1 = (x, max) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  const lista = x => (Array.isArray(x) ? x : [])
  const tareas = lista(d.tareas).map(t => {
    const area = AREAS_TAREA.includes(t?.area) ? t.area : 'trabajadores'
    const supervisor = SUPERVISORES[area]
    // El responsable tiene que ser del equipo del área; si no, la tarea queda a cargo del supervisor.
    const delEquipo = (equipos[area] || []).some(g => g.id === t?.responsable)
    return { tarea: texto1(t?.tarea, 500), area, responsable: delEquipo ? t.responsable : supervisor, supervisor, vence: fechaValida(t?.vence, hoyISO) ? t.vence : null }
  }).filter(t => t.tarea.length >= 3).slice(0, 30)
  const vistos = new Set()
  const calendario = lista(d.calendario).map(c => ({
    fecha: c?.fecha, tema: texto1(c?.tema, 300),
    redes: [...new Set(lista(c?.redes).filter(r => ['linkedin', 'x', 'instagram'].includes(r)))],
    formato_instagram: ['reel', 'carrusel', 'ninguno'].includes(c?.formato_instagram) ? c.formato_instagram : 'ninguno',
  })).filter(c => fechaValida(c.fecha, hoyISO) && c.tema.length >= 3 && c.redes.length && !vistos.has(c.fecha) && vistos.add(c.fecha))
    .map(c => ({ ...c, formato_instagram: c.redes.includes('instagram') ? c.formato_instagram : 'ninguno' }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, MAX_DIAS_CALENDARIO)
  return {
    titulo: texto1(d.titulo, 200) || 'Reunión',
    resumen: String(d.resumen ?? '').trim().slice(0, 3000),
    decisiones: lista(d.decisiones).map(x => texto1(x, 400)).filter(Boolean).slice(0, 20),
    seguimiento: lista(d.seguimiento).map(x => texto1(x, 400)).filter(Boolean).slice(0, 15),
    tareas,
    sistemas: lista(d.sistemas).map(x => ({ titulo: texto1(x?.titulo, 200), detalle: String(x?.detalle ?? '').trim().slice(0, 4000) })).filter(x => x.titulo.length >= 3).slice(0, 5),
    calendario,
  }
}

// Los pedidos que Mesa de entrada (Sistemas) deja con el acta: los técnicos y, si hay calendario, cargarlo en UP.
export function pedidosDelActa(acta) {
  const pedidos = acta.sistemas.map(x => ({ agente: 'sistemas:mesa_entrada', titulo: x.titulo, detalle: `Sale del acta «${acta.titulo}».\n\n${x.detalle}`.slice(0, 4000), accion: { tipo: 'programar' } }))
  if (acta.calendario.length) {
    const c = acta.calendario
    pedidos.push({
      agente: 'sistemas:mesa_entrada',
      titulo: `Cargar el calendario de UP: ${c.length} ${c.length === 1 ? 'día' : 'días'} (${c[0].fecha} a ${c.at(-1).fecha})`,
      detalle: `Sale del acta «${acta.titulo}». Al aprobarlo se cargan en el calendario de UP los días que todavía no tienen publicación; los que ya tienen, no se tocan. Desde ahí la cadena de UP escribe los borradores sola, como siempre.`,
      accion: { tipo: 'cargar_calendario_up', titulo: acta.titulo, dias: c },
    })
  }
  return pedidos
}

// El chat de la oficina, para el prompt: los últimos mensajes (el más viejo primero).
const lineasGeneral = (general, nombre) => general.slice(-30).map(m => `- ${m.autor === 'daniela' ? 'Daniela' : nombre(m.autor)}: ${recortar(m.texto, 200)}`).join('\n')
// La IA a veces escribe los ids («up:disenador») en vez de los nombres: se cambian por el nombre (sin lo que va entre paréntesis).
const ID_EN_TEXTO = /\b(?:trabajadores|up|pdg|sistemas|admin):[a-z0-9_-]{0,39}[a-z0-9_]\b/g
export const conNombres = (texto, nombres = {}) => String(texto ?? '').replace(ID_EN_TEXTO, id => (nombres[id] ? String(nombres[id]).split(' (')[0] : id))
const leerMensajesGeneral = (lista, validos, max) => (Array.isArray(lista) ? lista : [])
  .map(n => ({ autor: String(n?.autor ?? n?.agente ?? ''), texto: String(n?.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 600) }))
  .filter(n => validos.has(n.autor) && n.texto.length >= 2).slice(0, max)

// ---------- El chat de la oficina ----------
// Daniela escribe en el chat de todos y contestan todos, como en un grupo.
export function validarGeneral(body) {
  const texto = String(body?.general ?? '').trim().slice(0, MAX_CARACTERES)
  return texto ? { ok: true, texto } : { ok: false, error: 'Falta el mensaje.' }
}
export function sistemaGeneral(plantel, general = [], hoy) {
  const nombre = id => plantel.find(g => g.id === id)?.nombre ?? id
  return `Es el chat de toda la Oficina de agentes del Second Brain de Daniela (la dueña), como un grupo de trabajo. Hoy es ${hoy}.

Plantel (id: nombre):
${plantel.map(g => `- ${g.id}: ${g.nombre}${generoDe(g.id) === 'f' ? ' (mujer)' : ' (varón)'}`).join('\n')}

Lo último del chat (el último mensaje es de Daniela):
${lineasGeneral(general, nombre)}

Contestan TODOS los del plantel, uno por uno, como en un grupo de trabajo: cada uno una vez (si Daniela nombra a alguien,
ese contesta primero). Pueden responderse entre ellos y retomar lo que dijo otro. Cada uno en primera persona, en español
rioplatense, corto (1 oración), desde su área de trabajo. Todo es laboral: nada de vida personal ni relaciones.
Nadie pide permisos ni claves por este chat. En el texto se nombra a la gente por su nombre, nunca por su id.
Si alguno tiene un malentendido de trabajo con Daniela (no entendió algo, ella lo contradijo), además le escribe
por privado para aclararlo (en "aclarar", como mucho 2; lista vacía si no hay): en vez de pedir una reunión, le abre un chat.

Respondé SOLO con JSON: {"respuestas":[{"autor":"<id exacto>","texto":"..."}],"aclarar":[{"agente":"<id exacto>","texto":"lo que le escribe por privado"}]}`
}
export function leerGeneral(texto, idsValidos) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let d = null
  if (desde >= 0 && hasta > desde) { try { d = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { d = null } }
  return leerMensajesGeneral(d?.respuestas, new Set(idsValidos), idsValidos.length)
}
// Los que le escriben a Daniela por privado para aclarar un malentendido (desde el chat de la oficina).
export function leerAclarar(texto, idsValidos) {
  const crudo = String(texto ?? '')
  const desde = crudo.indexOf('{'), hasta = crudo.lastIndexOf('}')
  let d = null
  if (desde >= 0 && hasta > desde) { try { d = JSON.parse(crudo.slice(desde, hasta + 1)) } catch { d = null } }
  return leerMensajesGeneral((Array.isArray(d?.aclarar) ? d.aclarar : []).map(x => ({ autor: x?.agente, texto: x?.texto })), new Set(idsValidos), 2)
    .map(x => ({ agente: x.autor, texto: x.texto }))
}
