// Esta semana: en qué está cada red de cada día y cuál es el próximo paso. Reúne lo que antes estaba en Hoy,
// Necesito que me cuentes y Revisor.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function aFecha(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}
const aIso = f => f.toISOString().slice(0, 10)

// El lunes de la semana de esa fecha.
export function lunesDe(iso) {
  const f = aFecha(iso)
  f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7))
  return aIso(f)
}

export function sumarDias(iso, n) {
  const f = aFecha(iso)
  f.setUTCDate(f.getUTCDate() + n)
  return aIso(f)
}

// La semana que se muestra: la de hoy si le quedan publicaciones; si no, la de la próxima publicación.
// Devuelve los días de esa semana (sin los salteados) y los que vienen después, o null si no hay nada adelante.
export function semanaVisible(dias, hoy) {
  const futuros = dias.filter(d => !d.salteado && d.fecha >= hoy)
  if (!futuros.length) return null
  const desde = lunesDe(futuros[0].fecha)
  const hasta = sumarDias(desde, 6)
  return { desde, hasta, dias: futuros.filter(d => d.fecha <= hasta), despues: futuros.filter(d => d.fecha > hasta) }
}

// «Semana del 4 al 8 de enero», con el primer y el último día que tienen publicación.
export function tituloSemana(dias) {
  const [a, b] = [dias[0].fecha, dias[dias.length - 1].fecha].map(aFecha)
  const dia = f => f.getUTCDate()
  const mes = f => MESES[f.getUTCMonth()]
  if (a.getTime() === b.getTime()) return `Semana del ${dia(a)} de ${mes(a)}`
  if (a.getUTCMonth() === b.getUTCMonth()) return `Semana del ${dia(a)} al ${dia(b)} de ${mes(b)}`
  return `Semana del ${dia(a)} de ${mes(a)} al ${dia(b)} de ${mes(b)}`
}

// Las redes que publican ese día (Instagram sin formato no cuenta).
export const redesDelDia = dia => dia.redes.filter(r => r !== 'instagram' || dia.formato_instagram !== 'ninguno')

// En qué está una red de un día. grupo: necesita | lista | programada | publicada | sin_borrador.
// envio: { conectada, hora } de esa red si se publica sola.
export function estadoRed(pieza, fecha, hoy, envio, automatica) {
  if (!pieza || (pieza.estado === 'pendiente' && !pieza.texto)) return { grupo: 'sin_borrador', texto: 'Sin borrador todavía' }
  if (pieza.error_publicacion) return { grupo: 'necesita', texto: 'Te necesita: no se pudo publicar' }
  if (pieza.estado === 'error') return { grupo: 'necesita', texto: 'Te necesita: no se pudo generar' }
  if (pieza.estado === 'falta_info') return { grupo: 'necesita', texto: 'Te necesita: falta un dato' }
  if (pieza.estado === 'revision') return { grupo: 'necesita', texto: 'Te necesita: el revisor marcó algo' }
  if (pieza.estado === 'publicado') return { grupo: 'publicada', texto: 'Publicada' }
  if (pieza.estado === 'aprobado') {
    if (automatica && envio?.conectada && envio.hora && fecha >= hoy) return { grupo: 'programada', texto: `Programada ${envio.hora}` }
    if (fecha <= hoy) return { grupo: 'necesita', texto: 'Te necesita: se publica a mano' }
    return { grupo: 'programada', texto: 'Aprobada: ese día se publica a mano' }
  }
  return { grupo: 'lista', texto: 'Lista para aprobar' }
}

// El próximo paso de un día, de lo más urgente a lo menos. estados: { red: estadoRed }.
// tipo: responder | revisar | reintentar | publicar | aprobar | generar | abrir.
export function proximoPaso(redes, piezas, estados) {
  const de = red => piezas.find(p => p.red === red)
  const primera = cond => redes.find(r => de(r) && cond(de(r), estados[r]))
  let red
  if ((red = primera(p => p.estado === 'falta_info'))) return { tipo: 'responder', red }
  if ((red = primera(p => ['revision', 'error'].includes(p.estado) && !p.error_publicacion))) return { tipo: 'revisar', red }
  if ((red = primera(p => p.error_publicacion))) return { tipo: 'reintentar', red }
  if ((red = primera((p, e) => p.estado === 'aprobado' && e.grupo === 'necesita'))) return { tipo: 'publicar', red }
  if ((red = primera((p, e) => e.grupo === 'lista'))) return { tipo: 'aprobar', red }
  if (redes.some(r => estados[r].grupo === 'sin_borrador')) return { tipo: 'generar', red: redes.find(r => estados[r].grupo === 'sin_borrador') }
  return { tipo: 'abrir', red: redes[0] }
}

// Cuántas piezas de la semana hay en cada grupo, para los contadores de arriba.
export function contar(estados) {
  const c = { necesita: 0, lista: 0, programada: 0, publicada: 0 }
  for (const e of estados) if (e.grupo in c) c[e.grupo]++
  return c
}

// «Instagram y LinkedIn», «X, Instagram y LinkedIn».
export function lista(nombres) {
  return nombres.length < 2 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}
