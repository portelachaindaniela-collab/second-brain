// Lo que calcula la pantalla «Hoy», sin tocar la base. Cada salida es una red de una pieza (tabla up_salidas); las del
// mismo día con el mismo título forman una pieza.
export const NOMBRE_RED = { x: 'X', linkedin: 'LinkedIn', instagram: 'Instagram', video: 'Video', web: 'Blog', otra: 'Otra red' }
const ORDEN_RED = ['x', 'linkedin', 'instagram', 'video', 'web', 'otra']

export const nombreRed = s => (s.red === 'otra' && s.nombre) || NOMBRE_RED[s.red]

export function agrupar(salidas) {
  const grupos = new Map()
  for (const s of salidas) {
    const clave = `${s.fecha}|${s.titulo}`
    if (!grupos.has(clave)) grupos.set(clave, { clave, fecha: s.fecha, titulo: s.titulo, salidas: [] })
    grupos.get(clave).salidas.push(s)
  }
  return [...grupos.values()].map(g => ({ ...g, salidas: g.salidas.sort((a, b) => ORDEN_RED.indexOf(a.red) - ORDEN_RED.indexOf(b.red)) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// Lo de hoy, lo de días anteriores que quedó sin publicar (así nada se pierde) y lo que ya tiene día.
export function repartir(salidas, hoy) {
  const grupos = agrupar(salidas)
  return {
    hoy: grupos.filter(g => g.fecha === hoy),
    atrasadas: grupos.filter(g => g.fecha < hoy && g.salidas.some(s => !s.publicada_at)),
    futuras: grupos.filter(g => g.fecha > hoy),
  }
}

// Lo que ya salió, con lo último primero. De cada pieza van solo las redes publicadas.
const ultima = g => g.salidas.map(s => s.publicada_at).sort().at(-1)
export const publicadas = salidas => agrupar(salidas.filter(s => s.publicada_at)).sort((a, b) => ultima(b).localeCompare(ultima(a)))

export const cuenta = salidas => `${salidas.filter(s => s.publicada_at).length} de ${salidas.length} publicadas`

export const tapaDe = grupo => grupo.salidas.find(s => s.portada)?.portada
  ?? grupo.salidas.flatMap(s => s.archivos).find(a => a.tipo?.startsWith('image/'))?.ruta ?? null

// Las piezas elegidas que todavía no tienen día: las que esperan el sí y las que ya lo tienen.
export function sinDia(piezas) {
  return piezas.filter(p => p.elegida && p.up_variantes.length && !p.up_variantes.some(v => v.estado === 'enviada')).map(p => ({
    id: p.id, material_id: p.material_id, titulo: p.titulo, portada: p.portada,
    estado: p.up_variantes.some(v => v.estado === 'borrador') ? 'Espera tu sí' : 'Aprobada, falta el día',
    muestra: [...p.up_variantes].sort((a, b) => ORDEN_RED.indexOf(a.red) - ORDEN_RED.indexOf(b.red))[0],
  }))
}

export function textoBajar(archivos) {
  const videos = archivos.filter(a => a.tipo?.startsWith('video/')).length
  if (videos === archivos.length) return videos === 1 ? 'Bajar el video' : `Bajar los ${videos} videos`
  if (videos) return `Bajar los ${archivos.length} archivos`
  return archivos.length === 1 ? 'Bajar la imagen' : `Bajar las ${archivos.length} imágenes`
}

// Los posteos de un hilo («1/ … 2/ …»), sin la numeración. Un posteo puede tener renglones en blanco adentro.
export function posteosDe(texto) {
  const t = texto.trim()
  if (!/^1\/\s/.test(t)) return t ? [t] : []
  return t.split(/\n\s*\n(?=\d+\/\s)/).map(p => p.replace(/^\d+\/\s*/, '').trim())
}
export const abrirX = posteo => `https://x.com/intent/post?text=${encodeURIComponent(posteo)}`

// Lo que se pega en la red: de Instagram y de los videos va solo el caption, porque el resto ya está en las imágenes.
export const paraPegar = s => (['instagram', 'video'].includes(s.red) && s.texto.split(/\n\s*Caption:[ \t]*\n/)[1]?.trim()) || s.texto

// El link es opcional. Se acepta sin https:// y se descarta lo que no sea una dirección web.
export function leerLink(texto) {
  const t = texto.trim()
  if (!t) return { link: null }
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`)
    if (/^https?:$/.test(u.protocol) && u.hostname.includes('.')) return { link: u.href }
  } catch { /* cae al aviso */ }
  return { error: 'Ese link no parece una dirección web. Revisalo o dejalo vacío.' }
}

// Lo aprobado en la mesa de Piezas, listo para «Hoy».
export function filasDeSalida(variantes, { titulo, fecha, portada = null, proyecto = null }) {
  return variantes.filter(v => v.estado === 'aprobada' && v.red !== 'otra')
    .map(v => ({ fecha, titulo, red: v.red, texto: v.texto, portada, proyecto, variante_id: v.id }))
}
