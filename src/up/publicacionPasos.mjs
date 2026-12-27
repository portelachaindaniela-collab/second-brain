// La pantalla Publicación en cuatro pasos: datos, textos, vista previa, aprobar. Cada paso dice si está listo, si es
// el que toca, si espera algo de Daniela o si todavía no llegó. Lógica pura: la vista solo la muestra.

const NOMBRE = { linkedin: 'LinkedIn', x: 'X', instagram: 'Instagram' }
const de = (n, total) => `${n} de ${total} ${total === 1 ? 'red' : 'redes'}`

/**
 * @param {string[]} redes las redes de la publicación
 * @param {{ red: string, estado: string, texto?: string | null, datos_usados?: string[] | null }[]} piezas
 * @returns {{ id: string, nombre: string, estado: 'listo' | 'actual' | 'atencion' | 'pendiente', detalle: string }[]}
 */
export function pasosPublicacion(redes, piezas) {
  const pieza = r => piezas.find(p => p.red === r)
  const total = redes.length
  const conTexto = redes.filter(r => (pieza(r)?.texto || '').trim()).length
  const aprobadas = redes.filter(r => ['aprobado', 'publicado'].includes(pieza(r)?.estado)).length
  const faltaInfo = redes.some(r => pieza(r)?.estado === 'falta_info')
  const marcadas = redes.filter(r => ['revision', 'error'].includes(pieza(r)?.estado))
  const datos = idsDatosUsados(piezas).length

  const paso1 = faltaInfo
    ? { estado: 'atencion', detalle: 'Falta un dato: respondé la pregunta' }
    : datos || conTexto
      ? { estado: 'listo', detalle: datos ? `${datos} ${datos === 1 ? 'dato' : 'datos'} de la ficha` : 'Escrito a mano' }
      : { estado: 'actual', detalle: 'Los agentes los eligen al generar' }

  const paso2 = marcadas.length
    ? { estado: 'atencion', detalle: `El revisor marcó ${marcadas.map(r => NOMBRE[r] || r).join(' y ')}` }
    : conTexto === total
      ? { estado: 'listo', detalle: de(conTexto, total) }
      : { estado: paso1.estado === 'listo' ? 'actual' : 'pendiente', detalle: de(conTexto, total) }

  const paso3 = conTexto
    ? { estado: conTexto === total ? 'listo' : 'actual', detalle: 'Se ve al lado mientras escribís' }
    : { estado: 'pendiente', detalle: 'Aparece cuando haya texto' }

  const paso4 = aprobadas === total
    ? { estado: 'listo', detalle: aprobadas === 1 ? 'Aprobada' : 'Todas aprobadas' }
    : { estado: paso2.estado === 'listo' ? 'actual' : 'pendiente', detalle: `${aprobadas} de ${total} aprobadas` }

  return [
    { id: 'datos', nombre: 'Datos', ...paso1 },
    { id: 'textos', nombre: 'Textos', ...paso2 },
    { id: 'vista', nombre: 'Vista previa', ...paso3 },
    { id: 'aprobar', nombre: 'Aprobar y programar', ...paso4 },
  ]
}

/** Los ids de la ficha que usaron los agentes en cualquiera de las redes, sin repetir. */
export function idsDatosUsados(piezas) {
  return [...new Set(piezas.flatMap(p => p.datos_usados || []))]
}

/**
 * Qué pasa después de aprobar una red: si sale sola y cuándo, o si se publica a mano.
 * @param {string} red
 * @param {{ automatica: boolean, conectada?: boolean, hora?: string | null }} envio
 * @param {string} fecha la fecha de la publicación, AAAA-MM-DD
 * @param {string} hoy AAAA-MM-DD
 */
export function comoSale(red, envio, fecha, hoy) {
  const nombre = NOMBRE[red] || red
  if (!envio?.automatica) return { sola: false, texto: `${nombre} se publica a mano: cuando la apruebes, copiá el texto y bajá lo adjunto desde acá.` }
  if (fecha < hoy) return { sola: false, texto: 'Ese día ya pasó, así que no sale sola: publicala vos y tocá «Ya publiqué» en Esta semana.' }
  if (!envio.conectada) return { sola: false, texto: `Para que salga sola, conectá ${nombre} en Redes.` }
  if (!envio.hora) return { sola: false, texto: `Para que salga sola, elegí un horario para ${nombre} en Redes.` }
  return { sola: true, texto: `Al aprobarla, sale sola ${fecha === hoy ? 'hoy' : 'ese día'} a las ${envio.hora}.` }
}
