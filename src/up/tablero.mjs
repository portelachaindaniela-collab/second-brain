// Tablero de trabajadores de UP: arma las columnas a partir de las tareas de up_tareas (las llena la base sola, ver
// supabase/migrations/20261221150000_up_tablero_trabajadores.sql).

export const TRABAJADORES = [
  { id: 'daniela', nombre: 'Vos', rol: 'Respondés, aprobás y publicás lo que no sale solo' },
  { id: 'estratega', nombre: 'Estratega', rol: 'Arma la idea y el formato de cada pieza', proximamente: true },
  { id: 'redactor', nombre: 'Redactor', rol: 'Escribe los textos de LinkedIn, Instagram y X' },
  { id: 'disenador', nombre: 'Diseñador', rol: 'Arma las placas de los carruseles y los videos de los reels' },
  { id: 'filmmaker', nombre: 'Filmmaker', rol: 'Va a grabar y editar los reels', proximamente: true },
  { id: 'editora', nombre: 'Editora', rol: 'Va a revisar la calidad y la marca antes de que te llegue', proximamente: true },
  { id: 'publicador', nombre: 'Publicador', rol: 'Publica en LinkedIn a su hora' },
  { id: 'analista', nombre: 'Analista', rol: 'Va a medir qué funcionó para ajustar la semana siguiente', proximamente: true },
]

export const ESTADO_TAREA = { trabada: 'Trabada', trabajando: 'Trabajando', esperando: 'En la fila', hecha: 'Hecha' }
const ORDEN_ESTADO = { trabada: 0, trabajando: 1, esperando: 2, hecha: 3 }
export const DIAS_HECHAS = 7
// Más que esto en «trabajando» sin terminar: el trabajador probablemente se cayó a mitad (el Redactor tarda un par de
// minutos y el Diseñador, menos de 15).
export const MINUTOS_COLGADA = 30

// Cómo se muestra una tarea: una que lleva demasiado «trabajando» se muestra trabada, con el motivo.
export function comoSeVe(tarea, ahora = Date.now()) {
  if (tarea.estado !== 'trabajando' || !tarea.empezada_at) return tarea
  const minutos = Math.floor((ahora - Date.parse(tarea.empezada_at)) / 60_000)
  if (minutos < MINUTOS_COLGADA) return tarea
  return { ...tarea, estado: 'trabada', nota: `Arrancó hace ${minutos >= 120 ? `${Math.floor(minutos / 60)} horas` : `${minutos} minutos`} y no terminó: probablemente se cortó a mitad.` }
}

function diasAntes(hoy, n) {
  const d = new Date(`${hoy}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

// Desde cuándo se cuentan las tareas terminadas (las de la última semana).
export function desdeHechas(hoy) { return diasAntes(hoy, DIAS_HECHAS) }

// Una columna por trabajador: sus tareas abiertas (primero lo trabado, después lo que está haciendo, después la fila;
// dentro de cada grupo, lo más próximo primero) y cuántas terminó en la última semana.
export function armarTablero(tareas, hoy, ahora = Date.now()) {
  const desde = desdeHechas(hoy)
  return TRABAJADORES.map(t => {
    const suyas = (tareas || []).filter(x => x.trabajador === t.id).map(x => comoSeVe(x, ahora))
    const abiertas = suyas.filter(x => x.estado !== 'hecha')
      .sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] || a.fecha.localeCompare(b.fecha))
    const hechas = suyas.filter(x => x.estado === 'hecha' && String(x.terminada_at || '').slice(0, 10) >= desde).length
    const estado = abiertas.some(x => x.estado === 'trabada') ? 'trabada'
      : abiertas.some(x => x.estado === 'trabajando') ? 'trabajando'
      : abiertas.length ? 'esperando' : 'libre'
    return { ...t, abiertas, hechas, estado }
  })
}

// La frase de arriba del tablero: lo primero que tiene que saber Daniela.
export function resumenTablero(columnas) {
  const tuyas = columnas.find(c => c.id === 'daniela')?.abiertas.length || 0
  const trabados = columnas.filter(c => c.id !== 'daniela' && c.estado === 'trabada').map(c => c.nombre)
  const trabajando = columnas.filter(c => c.estado === 'trabajando').map(c => c.nombre)
  const partes = []
  if (tuyas) partes.push(tuyas === 1 ? 'Tenés 1 cosa para hacer.' : `Tenés ${tuyas} cosas para hacer.`)
  if (trabados.length) partes.push(`${unir(trabados)} ${trabados.length === 1 ? 'está trabado' : 'están trabados'}.`)
  if (trabajando.length) partes.push(`${unir(trabajando)} ${trabajando.length === 1 ? 'está trabajando' : 'están trabajando'}.`)
  return partes.join(' ') || 'Nadie tiene trabajo pendiente.'
}

function unir(nombres) {
  return nombres.length < 2 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
}

// A qué pantalla de UP lleva una tarea tuya para resolverla.
export function adondeIr(tarea) {
  if (tarea.trabajador !== 'daniela' || tarea.estado === 'hecha') return null
  if (tarea.pedido.startsWith('Responder')) return 'preguntas'
  if (tarea.pedido.startsWith('Revisar')) return 'revisor'
  return 'redes'
}
