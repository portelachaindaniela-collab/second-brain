// Cálculos del mapa de Hoy: la forma de las islas, las paradas del día y por dónde va el bote. Sin red ni React.
const MAX_PARADAS = 4
export const SALIDA_X = 285
const LLEGADA_X = 860

const finDe = e => e.ends_at ? Date.parse(e.ends_at) : Date.parse(e.starts_at) + 3_600_000

// La ruta es una ola: dada una x del mapa, la altura a la que pasa.
export const alturaRuta = x => Math.round(352 + 32 * Math.sin((x - SALIDA_X) / 110))

export function caminoRuta(desde = SALIDA_X + 30, hasta = LLEGADA_X) {
  const puntos = []
  for (let x = desde; x <= hasta; x += 15) puntos.push(`${x} ${alturaRuta(x)}`)
  return `M${puntos.join('L')}`
}

// Eventos de hoy con hora, como paradas de la ruta. Entran cuatro: si hay más, se muestran desde la última que pasó.
export function paradasDelDia(eventos, ahora) {
  const conHora = eventos.filter(e => !e.all_day).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const proxima = conHora.findIndex(e => finDe(e) > ahora)
  const desde = proxima < 0 ? conHora.length - MAX_PARADAS : proxima - 1
  const inicio = Math.max(0, Math.min(desde, conHora.length - MAX_PARADAS))
  const visibles = conHora.slice(inicio, inicio + MAX_PARADAS)
  const paso = visibles.length > 1 ? Math.min(190, 462 / (visibles.length - 1)) : 0
  const primera = visibles.length > 3 ? 372 : visibles.length > 1 ? 425 : 560
  return visibles.map((e, i) => {
    const x = Math.round(primera + i * paso)
    const momento = finDe(e) <= ahora ? 'paso' : Date.parse(e.starts_at) <= ahora ? 'ahora' : 'falta'
    return { evento: e, x, y: alturaRuta(x), momento }
  })
}

// El bote: en la salida antes de la primera parada, sobre la que está pasando, a mitad de camino entre dos, o al final.
export function posicionBote(paradas) {
  const en = x => ({ x, y: alturaRuta(x) })
  const actual = paradas.find(p => p.momento === 'ahora')
  if (actual) return en(actual.x)
  const proxima = paradas.findIndex(p => p.momento === 'falta')
  if (proxima < 0) return en(paradas.length ? LLEGADA_X : SALIDA_X)
  if (proxima === 0) return en(SALIDA_X)
  return en(Math.round((paradas[proxima - 1].x + paradas[proxima].x) / 2))
}

// Contorno de una isla: un círculo achatado y ondulado. La misma semilla da siempre la misma forma.
export function contornoIsla(cx, cy, r, semilla) {
  const fase = k => ((Math.sin(semilla * 12.9898 + k * 78.233) * 43758.5453) % 1) * 2 * Math.PI
  const n = 42
  const puntos = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n
    const k = 1 + 0.2 * (Math.sin(2 * a + fase(0)) * 0.5 + Math.sin(3 * a + fase(1)) * 0.45 + Math.sin(5 * a + fase(2)) * 0.25)
    return [cx + r * k * Math.cos(a), cy + r * 0.72 * k * Math.sin(a)]
  })
  return `M${puntos.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

// La frase de arriba: qué sigue ahora, y cuánto hay pendiente.
export function fraseDelDia({ eventos, tareas, mails, ahora, hora }) {
  const conHora = eventos.filter(e => !e.all_day).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const sigue = conHora.find(e => Date.parse(e.starts_at) > ahora)
  const agenda = sigue ? `Lo próximo, a las ${hora(sigue.starts_at)}: ${sigue.title}.`
    : eventos.length ? 'No te queda nada agendado por hoy.' : 'Mar en calma: no tenés nada agendado hoy.'
  return `${agenda} ${plural(tareas, 'tarea pendiente', 'tareas pendientes')} y ${plural(mails, 'mail sin leer', 'mails sin leer')}.`
}
