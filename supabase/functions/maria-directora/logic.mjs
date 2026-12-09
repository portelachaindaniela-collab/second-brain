// María directora: lógica pura (prompts, lectura del plan, qué toca después). index.ts hace las llamadas y guarda.
// Una misión avanza de a un paso por vuelta: planificar → una tarea por vuelta (el agente la hace y María la revisa)
// → cerrar (María escribe el documento final). Todo lo que hacen queda como borrador: nada sale para afuera.
import { armarProveedores, GROQ_URL, OPENROUTER_URL, LIMITE_TOKENS_GROQ } from '../_shared/ia.mjs'

export const MARIA = 'trabajadores:maria'
export const MAX_TAREAS = 14
export const MAX_RESULTADO = 9000
const MAX_CONTEXTO_PREVIO = 3500
// Los de PDG que trabajan sobre una cuenta puntual o sola no entran en las misiones.
const NO_EN_MISIONES = ['femina', 'prospector', 'demo', 'propuesta']

// María piensa con un modelo más fuerte (OpenRouter, MARIA_MODELO); si no hay crédito o falla, con el de Groq.
export function proveedoresMaria(env) {
  const lista = []
  if (env.OPENROUTER_API_KEY) lista.push({ nombre: 'openrouter', funcion: 'maria-directora', url: OPENROUTER_URL, clave: env.OPENROUTER_API_KEY, modelo: env.MARIA_MODELO || 'anthropic/claude-sonnet-5.5' })
  if (env.GROQ_API_KEY) lista.push({ nombre: 'groq', funcion: 'maria-directora', url: GROQ_URL, clave: env.GROQ_API_KEY, modelo: 'openai/gpt-oss-120b', limiteTokens: LIMITE_TOKENS_GROQ })
  return lista
}
// Para investigar en internet: el mismo modelo de María con búsqueda web de OpenRouter (":online").
export const conBusqueda = provs => provs.map(p => p.nombre === 'openrouter' ? { ...p, modelo: `${p.modelo}:online` } : p)
// Los agentes trabajan con la IA de siempre (Groq, con respaldo en OpenRouter).
export const proveedoresAgentes = env => armarProveedores(env, 'maria-directora', { groq: 'openai/gpt-oss-120b' })

// El equipo que María puede usar: los de PDG que no necesitan una cuenta (Objeciones, Marketing y los de
// marketing) y ella misma para investigar en internet.
export function plantel(agentesPdg = []) {
  const pdg = agentesPdg.filter(a => !NO_EN_MISIONES.includes(a.clave)).map(a => ({ id: `pdg:${a.clave}`, clave: a.clave, nombre: a.nombre, rol: recortar(a.rol, 220) }))
  return [{ id: MARIA, clave: 'maria', nombre: 'María', rol: 'Directora. Investiga en internet con fuentes (mercado, datos, tendencias, competidores) y resume lo que encontró.' }, ...pdg]
}

export function recortar(t, max) {
  const s = String(t ?? '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

export function validarObjetivo(texto) {
  const objetivo = String(texto ?? '').trim()
  if (objetivo.length < 10) return { ok: false, error: 'Contale a María el objetivo con un poco más de detalle.' }
  return { ok: true, objetivo: objetivo.slice(0, 4000) }
}

const textoIndicaciones = (ind = []) => ind.length ? `\nIndicaciones que te fue dando Daniela (mandan sobre todo lo demás):\n${ind.map(i => `- ${i.texto}`).join('\n')}\n` : ''

// ---------- Plan ----------
export function mensajesPlan({ objetivo, equipo, indicaciones = [], manual = '', hoy }) {
  const sistema = `Sos María, la directora de la oficina de agentes del Second Brain de Daniela. Hoy es ${hoy}.
Daniela te encargó una misión. Tu trabajo es dirigirla: armás el plan, repartís el trabajo entre tu equipo, revisás lo
que entregan y al final le entregás un documento completo. Sos exigente y concreta, como una buena directora.

Lo que Daniela vende con Point Data Global (PDG) está en el manual de abajo: usalo para que el plan sea real.
=== MANUAL DE PDG ===
${recortar(manual, 6000) || '(vacío)'}

=== TU EQUIPO (id — nombre — qué hace) ===
${equipo.map(a => `${a.id} — ${a.nombre} — ${a.rol}`).join('\n')}

Cómo armar el plan:
- De 3 a 5 etapas, en orden, y entre 6 y ${MAX_TAREAS} tareas en total.
- Cada tarea es para UN agente del equipo (usá su id tal cual). Elegí al que de verdad hace eso: no le des a uno lo que es de otro.
- Si hace falta información de afuera (mercado, datos, tendencias, competidores), la primera etapa es investigar: esas tareas son tuyas (${MARIA}).
- El encargo dice qué tiene que entregar, con qué foco y para qué sirve en la misión. Una o dos oraciones.
- "usa": los números de tareas anteriores cuyo resultado necesita (ej. [1, 3]); [] si ninguna.
- Todo queda como borrador: nadie publica, agenda ni contacta a nadie.
${textoIndicaciones(indicaciones)}
Respondé SOLO con JSON, sin texto antes ni después:
{"titulo":"título corto de la misión","resumen":"2 o 3 oraciones: cómo la vas a encarar","etapas":[{"titulo":"…","tareas":[{"agente":"id","encargo":"…","usa":[]}]}]}`
  return [{ role: 'system', content: sistema }, { role: 'user', content: `La misión: ${objetivo}` }]
}

export function leerJSON(texto) {
  const s = String(texto ?? '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  const i = s.indexOf('{'), f = s.lastIndexOf('}')
  if (i < 0 || f < i) return null
  try { return JSON.parse(s.slice(i, f + 1)) } catch { return null }
}

// Plan guardado: { titulo, resumen, etapas: [{ titulo, tareas: ['t1', ...] }], tareas: [{ id, etapa, agente, encargo,
// usa: ['t1'], estado: 'pendiente' | 'hecha', intentos, nota, resultado, trabajo_id }] }.
export function leerPlan(texto, equipo) {
  const j = leerJSON(texto)
  if (!j || !Array.isArray(j.etapas)) return null
  const ids = new Set(equipo.map(a => a.id))
  const tareas = [], etapas = [], numero = {}
  let n = 0
  j.etapas.forEach((e, ie) => {
    const suyas = []
    for (const t of Array.isArray(e?.tareas) ? e.tareas : []) {
      n++
      if (!ids.has(t?.agente) || !String(t?.encargo ?? '').trim() || tareas.length >= MAX_TAREAS) continue
      const id = `t${tareas.length + 1}`
      numero[n] = id
      const usa = (Array.isArray(t.usa) ? t.usa : []).map(x => numero[Number(String(x).replace(/^t/i, ''))]).filter(Boolean)
      tareas.push({ id, etapa: ie, agente: t.agente, encargo: recortar(t.encargo, 600), usa, estado: 'pendiente', intentos: 0, nota: '', resultado: '' })
      suyas.push(id)
    }
    if (suyas.length) etapas.push({ titulo: recortar(e?.titulo || `Etapa ${ie + 1}`, 120), tareas: suyas })
  })
  if (!tareas.length) return null
  // Las etapas sin tareas válidas se sacan: se renumeran las de cada tarea.
  etapas.forEach((e, i) => e.tareas.forEach(id => { tareas.find(t => t.id === id).etapa = i }))
  return { titulo: recortar(j.titulo || 'Misión', 120), resumen: recortar(j.resumen, 600), etapas, tareas }
}

export function planEnTexto(plan, nombres = {}) {
  return [
    plan.resumen,
    ...plan.etapas.map((e, i) => [`\n## ${i + 1}. ${e.titulo}`, ...e.tareas.map(id => {
      const t = plan.tareas.find(x => x.id === id)
      return `- **${nombres[t.agente] ?? t.agente}**: ${t.encargo}`
    })].join('\n')),
  ].filter(Boolean).join('\n')
}

// ---------- Tareas ----------
// La próxima tarea pendiente cuyas tareas previas ya están hechas.
export function siguienteTarea(plan) {
  const hechas = new Set((plan?.tareas ?? []).filter(t => t.estado === 'hecha').map(t => t.id))
  return (plan?.tareas ?? []).find(t => t.estado === 'pendiente' && t.usa.every(u => hechas.has(u))) ?? null
}
export const faltanTareas = plan => (plan?.tareas ?? []).some(t => t.estado !== 'hecha')

// El pedido que recibe el agente: el encargo, para qué misión es, lo que entregaron antes y la nota de María si lo devolvió.
export function pedidoTarea(plan, tarea, objetivo, indicaciones = []) {
  const previos = tarea.usa.map(id => plan.tareas.find(t => t.id === id)).filter(t => t?.resultado)
  return [
    `María (la directora) te encarga esto como parte de la misión «${plan.titulo}».`,
    `Objetivo de la misión: ${recortar(objetivo, 800)}`,
    `Tu encargo: ${tarea.encargo}`,
    textoIndicaciones(indicaciones).trim(),
    ...previos.map(t => `--- Lo que ya entregó tu compañero (${t.agente}) ---\n${recortar(t.resultado, MAX_CONTEXTO_PREVIO)}`),
    tarea.nota ? `--- María te lo devolvió para corregir ---\n${tarea.nota}` : '',
    'Entregá el trabajo completo con tu formato de salida. Todo es borrador para Daniela: no publiques, no contactes, no prometas envíos.',
  ].filter(Boolean).join('\n\n')
}

// Las tareas de María (investigar): ella misma, con búsqueda en internet.
export function mensajesInvestigar({ plan, tarea, objetivo, indicaciones = [], hoy }) {
  return [
    { role: 'system', content: `Sos María, directora de la oficina de Daniela. Hoy es ${hoy}. Investigás en internet para la misión «${plan.titulo}» (objetivo: ${recortar(objetivo, 800)}).
Respondé en Markdown: ## Hallazgos (con datos concretos y su fuente entre paréntesis, con link), ## Qué significa para la misión, ## Lo que no pude confirmar.
No inventes cifras: si no encontrás un dato, decilo.${textoIndicaciones(indicaciones)}` },
    { role: 'user', content: pedidoTarea(plan, tarea, objetivo, []) },
  ]
}

// María revisa lo que entregó un agente: lo aprueba o se lo devuelve una vez con una nota concreta.
export function mensajesRevision({ plan, tarea, nombre, resultado, objetivo }) {
  return [
    { role: 'system', content: `Sos María, la directora. Revisás lo que entregó ${nombre} para la misión «${plan.titulo}» (objetivo: ${recortar(objetivo, 600)}).
Aprobalo si cumple el encargo, sirve para la misión y no inventa datos. Si no, devolvelo con una nota concreta de qué corregir.
${tarea.intentos >= 1 ? 'Ya se lo devolviste una vez: ahora aprobalo salvo que sea inservible.' : ''}
Respondé SOLO con JSON: {"aprobada":true|false,"nota":"una o dos oraciones"}` },
    { role: 'user', content: `Encargo: ${tarea.encargo}\n\nLo que entregó:\n${recortar(resultado, MAX_RESULTADO)}` },
  ]
}
export function leerRevision(texto) {
  const j = leerJSON(texto)
  if (!j || typeof j.aprobada !== 'boolean') return { aprobada: true, nota: '' }
  return { aprobada: j.aprobada, nota: recortar(j.nota, 600) }
}

// Aplica el resultado de una tarea al plan (sin mutar). Si María la devolvió y todavía puede corregirse, queda pendiente.
export function aplicarResultado(plan, tareaId, { resultado, revision, trabajo_id = null }) {
  return {
    ...plan,
    tareas: plan.tareas.map(t => {
      if (t.id !== tareaId) return t
      const devuelta = revision && !revision.aprobada && t.intentos < 1
      return { ...t, resultado: recortar(resultado, MAX_RESULTADO), trabajo_id: trabajo_id ?? t.trabajo_id ?? null, intentos: t.intentos + 1, nota: revision?.nota ?? '', estado: devuelta ? 'pendiente' : 'hecha' }
    }),
  }
}

// ¿Esta tarea cerró su etapa? Devuelve el índice de la etapa terminada o null.
export function etapaTerminada(plan, tareaId) {
  const t = plan.tareas.find(x => x.id === tareaId)
  if (!t || t.estado !== 'hecha') return null
  return plan.tareas.filter(x => x.etapa === t.etapa).every(x => x.estado === 'hecha') ? t.etapa : null
}

// ---------- Cierre ----------
export function mensajesCierre({ plan, objetivo, indicaciones = [], nombres = {}, hoy }) {
  const entregas = plan.tareas.map(t => `### ${nombres[t.agente] ?? t.agente} — ${t.encargo}\n${recortar(t.resultado, 4000)}`).join('\n\n')
  return [
    { role: 'system', content: `Sos María, la directora. Hoy es ${hoy}. Terminó el trabajo de tu equipo para la misión «${plan.titulo}».
Escribí el documento final para Daniela: completo, ordenado y accionable, integrando lo mejor de cada entrega (no las pegues una atrás de otra).
Formato en Markdown, con estos títulos:
## Resumen (5 líneas máximo: qué se propone y por qué)
## Diagnóstico
## Estrategia (objetivos, a quién, mensajes)
## Plan por trimestre (o por mes si la misión es corta)
## Redes y contenido
## Ideas (lista numerada, una por línea, con el formato \`1. [segmento] Idea de publicación en una frase\`: se pueden mandar al calendario de UP)
## Indicadores
## Lo que necesito que decidas
## Próximos pasos
No inventes cifras ni datos que no estén en las entregas: si falta algo, [DATO].${textoIndicaciones(indicaciones)}` },
    { role: 'user', content: `Objetivo: ${objetivo}\n\nPlan: ${plan.resumen}\n\nEntregas del equipo:\n\n${entregas}` },
  ]
}
export const resumenDe = doc => (String(doc ?? '').split(/^##\s+/m).find(s => /^resumen\b/i.test(s)) ?? '').replace(/^resumen\s*/i, '').trim()

// ---------- Progreso (lo usa también la pantalla) ----------
export function progreso(m) {
  const tareas = m?.plan?.tareas ?? []
  const hechas = tareas.filter(t => t.estado === 'hecha').length
  const etapas = (m?.plan?.etapas ?? []).map((e, i) => {
    const suyas = tareas.filter(t => t.etapa === i)
    const listas = suyas.filter(t => t.estado === 'hecha').length
    return { titulo: e.titulo, total: suyas.length, hechas: listas, estado: listas === suyas.length ? 'hecha' : listas || suyas.some(t => t.intentos) ? 'en_curso' : 'pendiente' }
  })
  const actual = m?.estado === 'trabajando' ? siguienteTarea(m.plan) : null
  const pct = m?.estado === 'terminada' ? 100 : m?.estado === 'planificando' ? 2 : Math.round(5 + (hechas / Math.max(1, tareas.length)) * (m?.estado === 'cerrando' ? 90 : 85))
  return { total: tareas.length, hechas, etapas, actual, pct }
}

// ---------- Rutina semanal ----------
// Lo que cada agente hace solo cada semana, sin que Daniela se lo pida. dia: 1 = lunes … 5 = viernes (Buenos Aires),
// desde las 9. numeros: lee lo que Daniela tiene medido. piezas: lo que es para redes queda como pieza en UP.
// cuenta: trabaja sobre la cuenta de PDG en esas etapas que hace más tiempo que no toca (si no hay ninguna, no corre;
// Objeciones, si no hay, trabaja en general).
export const MARCA_RUTINA = 'Rutina semanal'
export const HORA_RUTINA = 9
export const RUTINAS = [
  { clave: 'marketing-plan', dia: 1, numeros: true, pedido: 'Mirá los números y armá el plan de esta semana: qué funcionó, qué no y 3 acciones concretas, cada una con quién del equipo la hace (Redacción publicitaria, Video con IA, Marketing de producto, Investigación de clientes).' },
  { clave: 'customer-research', dia: 1, pedido: 'Investigá qué les está pasando esta semana a los clientes de PDG (clubes, ligas, agencias, medios y marcas del fútbol femenino): problemas, preguntas que se repiten y las frases que usan. Cerrá con 3 ideas de contenido que respondan a eso.' },
  { clave: 'prospector', dia: 1, cuenta: ['prospecto'], pedido: 'Investigá esta cuenta: si vale la pena, quién decide y cómo conviene entrarle.' },
  { clave: 'product-marketing', dia: 2, numeros: true, piezas: true, pedido: 'Elegí una función del Manual y armá su mensaje de la semana: para quién es, qué problema resuelve, la prueba y la frase de una línea. Dejá además un post de LinkedIn listo, como PIEZA.' },
  { clave: 'copywriting', dia: 2, numeros: true, piezas: true, pedido: 'Escribí los posts de la semana para las redes de Daniela: 2 de LinkedIn y 1 hilo de X sobre fútbol femenino y datos. Dejá cada uno como PIEZA, en días distintos de esta semana.' },
  { clave: 'video', dia: 3, piezas: true, pedido: 'Armá el reel de la semana: de 4 a 6 escenas cortas y su caption, sobre un dato o una idea fuerte de fútbol femenino. Dejalo como PIEZA reel.' },
  { clave: 'demo', dia: 3, cuenta: ['contactada', 'demo'], pedido: 'Prepará la demo para esta cuenta: qué mostrar, en qué orden y qué preguntarle.' },
  { clave: 'marketing', dia: 4, numeros: true, piezas: true, pedido: 'Armá el carrusel de la semana para Instagram (de 5 a 8 placas) sobre lo que más interesa según los números. Dejalo como PIEZA carrusel.' },
  { clave: 'propuesta', dia: 4, cuenta: ['demo', 'propuesta', 'negociacion'], pedido: 'Armá o actualizá la propuesta para esta cuenta con lo que sabemos.' },
  { clave: 'objeciones', dia: 5, cuenta: ['propuesta', 'negociacion'], sinCuentaIgual: true, pedido: 'Prepará las respuestas a las objeciones más probables de esta semana (de esta cuenta si hay una; si no, las que más aparecen en el fútbol femenino).' },
]

// Día de la semana (1 = lunes … 7 = domingo), hora y fecha del lunes de esta semana, en Buenos Aires (UTC−3, sin horario de verano).
export function semanaBA(ahora = new Date()) {
  const ba = new Date(ahora.getTime() - 3 * 3600_000)
  const dia = ba.getUTCDay() || 7
  const lunes = new Date(ba.getTime() - (dia - 1) * 86400_000).toISOString().slice(0, 10)
  return { dia, hora: ba.getUTCHours(), lunes, desde: `${lunes}T03:00:00.000Z` }
}

// Las rutinas que ya tocaban esta semana y todavía no se hicieron, de los que siguen en el equipo.
// equipo: claves de pdg_agentes; hechas: claves con un trabajo de rutina desde el lunes.
export function rutinasPendientes({ equipo = [], hechas = [], ahora = new Date(), rutinas = RUTINAS } = {}) {
  const { dia, hora } = semanaBA(ahora)
  if (dia > 5) return [] // el fin de semana no trabajan
  return rutinas.filter(r => equipo.includes(r.clave) && !hechas.includes(r.clave) && (r.dia < dia || (r.dia === dia && hora >= HORA_RUTINA)))
}
export const pedidoRutina = r => `${MARCA_RUTINA}: ${r.pedido}`

// Los viernes, María le manda a Daniela un solo correo con lo que el equipo dejó en borrador esa semana.
export const ASUNTO_RESUMEN = 'Lo que hizo el equipo esta semana'
export function resumenSemana(trabajos = [], nombres = {}) {
  if (!trabajos.length) return null
  const porAgente = new Map()
  for (const t of trabajos) {
    if (!porAgente.has(t.agente)) porAgente.set(t.agente, [])
    porAgente.get(t.agente).push(t)
  }
  const bloques = [...porAgente].map(([agente, lista]) => `### ${nombres[agente] ?? agente} (${lista.length})\n` +
    lista.map(t => `- ${recortar(String(t.pedido ?? 'Sin pedido').replace(/^Rutina semanal:\s*/, ''), 120)}\n  ${recortar(primeraIdea(t.texto), 260)}`).join('\n'))
  const piezas = trabajos.filter(t => /Quedó en el calendario de UP/.test(t.texto ?? '')).length
  return {
    asunto: ASUNTO_RESUMEN,
    cuerpo: `Esta semana el equipo dejó ${trabajos.length} ${trabajos.length === 1 ? 'trabajo' : 'trabajos'} en PDG${piezas ? ` (${piezas} con piezas para aprobar en el calendario de UP)` : ''}. Va lo principal de cada uno; lo completo está en PDG › Trabajos.\n\n${bloques.join('\n\n')}`,
  }
}
// La primera línea con contenido (sin títulos de Markdown).
function primeraIdea(texto) {
  return String(texto ?? '').split('\n').map(l => l.replace(/^[#>*\-\s]+/, '').trim()).find(l => l.length > 20) ?? ''
}

// ---------- Tareas de las reuniones ----------
// Las que un agente puede hacer solo: las de María (investiga y escribe) y las de los de PDG que escriben (no Femina ni
// los que trabajan sobre una cuenta), siempre que no pidan tocar el sistema, mandar algo o configurar: esas no las
// puede hacer nadie de la oficina y se cierran solas cuando vencen (o van como pedido a Sistemas).
const TECNICA = /(configur|program|c[oó]digo|tabla|columna|endpoint|github|\baction|script|base de datos|integr|\bapi\b|\bfeeds?\b|rss|conexi[oó]n|token|cuenta en el sistema|crear (la )?cuenta|instal|reactiv|deploy|despleg|\bmail|correo|invitaci|envi[aá]r|mand[aá]r|notificaci|agend|calendario interno|reuni[oó]n)/i
export const HACEN_TAREAS = ['objeciones', 'marketing', 'customer-research', 'product-marketing', 'marketing-plan', 'copywriting', 'video']
export function tareaHacible(t, equipo = []) {
  if (!['pendiente', 'en_curso'].includes(t?.estado) || TECNICA.test(String(t?.tarea ?? ''))) return null
  if (t.responsable === MARIA) return { tipo: 'maria' }
  const [area, clave] = String(t.responsable ?? '').split(':')
  return area === 'pdg' && HACEN_TAREAS.includes(clave) && equipo.includes(clave) ? { tipo: 'pdg', clave } : null
}
export const pedidoDeTarea = t => `Tarea de la reunión: ${t.tarea}${t.vence ? ` (vence ${t.vence})` : ''}. Hacela completa ahora, lista para usar.`
// Para que María la investigue con su mismo prompt de las misiones.
export const PLAN_TAREAS = { titulo: 'Tareas de las reuniones', tareas: [] }
export const OBJETIVO_TAREAS = 'Cumplir lo que quedó acordado en las reuniones de la oficina.'
