// Pantalla Piezas: lo que se calcula sin tocar la base (mezcla contra el plan, cómo se muestra cada variante y cómo
// pasan las aprobadas al calendario).

export const PLAN = { deportes: 35, ia: 25, automatizacion: 25, proyectos: 15 }
export const NOMBRE_PILAR = { deportes: 'Deportes', ia: 'IA', automatizacion: 'Automatización', proyectos: 'Proyectos' }
export const NOMBRE_VARIANTE = { x: 'X · hilo', video: 'Reel · TikTok · Shorts', instagram: 'Instagram · carrusel', linkedin: 'LinkedIn', web: 'Web', otra: 'Otra' }
export const ORDEN_VARIANTE = ['x', 'video', 'instagram', 'linkedin', 'web', 'otra']
export const PROYECTOS = [['pdg', 'Point Data Global'], ['odba', 'ODBA'], ['radar', 'Radar Laboral'], ['', 'Ninguno']]

// «deportes 63% · ia 13% · …» de las piezas elegidas, en el orden del plan.
export function mezcla(piezas) {
  if (!piezas.length) return 'ninguna'
  const cuenta = {}
  for (const p of piezas) cuenta[p.pilar] = (cuenta[p.pilar] ?? 0) + 1
  return Object.keys(PLAN).filter(k => cuenta[k]).map(k => `${NOMBRE_PILAR[k].toLowerCase()} ${Math.round((100 * cuenta[k]) / piezas.length)}%`).join(' · ')
}

// Pilares que quedan a más de 15 puntos de lo que pide el plan.
export function desvios(piezas) {
  if (!piezas.length) return []
  return Object.entries(PLAN).map(([k, meta]) => ({ pilar: k, real: Math.round((100 * piezas.filter(p => p.pilar === k).length) / piezas.length), meta }))
    .filter(d => Math.abs(d.real - d.meta) > 15)
}

const MARCAS_VIDEO = ['0–3 s', '3–20 s', '20–30 s']

// Cómo se lee una variante en su tarjeta: partes con una marca a la izquierda.
export function partesDe(v) {
  const c = v.contenido ?? {}
  if (v.red === 'x' && c.posts?.length) return c.posts.map((t, i) => ({ marca: `${i + 1}/${c.posts.length}`, texto: t }))
  if (v.red === 'video' && c.escenas?.length) {
    const n = c.escenas.length
    return [...c.escenas.map((e, i) => ({ marca: n === 3 ? MARCAS_VIDEO[i] : `Escena ${i + 1}`, texto: e.fondo ? `${e.texto} (Fondo: ${e.fondo})` : e.texto })), ...(c.caption ? [{ marca: 'Caption', texto: c.caption }] : [])]
  }
  if (v.red === 'instagram' && c.placas?.length) return [...c.placas.map((p, i) => ({ marca: `Placa ${i + 1}`, texto: [p.titulo, p.texto].filter(Boolean).join('. ') })), ...(c.caption ? [{ marca: 'Caption', texto: c.caption }] : [])]
  return String(v.texto ?? '').split(/\n\s*\n/).filter(t => t.trim()).map(t => ({ marca: '', texto: t.trim() }))
}

export const ordenarVariantes = vs => [...vs].sort((a, b) => ORDEN_VARIANTE.indexOf(a.red) - ORDEN_VARIANTE.indexOf(b.red) || a.nombre.localeCompare(b.nombre))

// Las variantes aprobadas que van al calendario: X, LinkedIn e Instagram en un día; si también se aprobó el video, va
// como reel en otra publicación del mismo día (Instagram tiene una sola pieza por publicación). Web y otras no tienen
// calendario: quedan aprobadas para copiar.
export function planDeEnvio(variantes, { pieza, material, fecha }) {
  const ap = variantes.filter(v => v.estado === 'aprobada')
  const de = red => ap.find(v => v.red === red && !v.nombre)
  const dia = (vs, formato) => ({
    calendario: { fecha, tema_semana: material, tema_dia: pieza, redes: vs.map(v => (v.red === 'video' ? 'instagram' : v.red)), formato_instagram: formato },
    variantes: vs,
  })
  const dias = []
  const principal = [de('linkedin'), de('x'), de('instagram') ?? de('video')].filter(Boolean)
  if (principal.length) dias.push(dia(principal, principal.some(v => v.red === 'instagram') ? 'carrusel' : principal.some(v => v.red === 'video') ? 'reel' : 'ninguno'))
  if (de('instagram') && de('video')) dias.push(dia([de('video')], 'reel'))
  const enviadas = new Set(dias.flatMap(d => d.variantes.map(v => v.id)))
  return { dias, fuera: ap.filter(v => !enviadas.has(v.id)) }
}

export function tipoDeArchivo(nombre) {
  const ext = String(nombre).toLowerCase().split('.').pop()
  if (ext === 'pdf') return 'pdf'
  if (['txt', 'md', 'markdown', 'csv'].includes(ext)) return 'texto'
  return null
}

export function mananaIso(hoy = new Date()) {
  const d = new Date(hoy)
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Una lectura que lleva más de 5 minutos sin terminar se cortó (la función se quedó sin tiempo): se puede volver a leer.
export const MINUTOS_LECTURA = 5
export function estadoMaterial(m, ahora = Date.now()) {
  if (m.estado === 'leyendo' && ahora - new Date(m.updated_at).getTime() > MINUTOS_LECTURA * 60000) return 'cortado'
  return m.estado
}
