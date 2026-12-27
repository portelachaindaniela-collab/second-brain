// Galería de UP: lo tuyo en internet (videos, apariciones y perfiles), para mostrar tu trabajo.

export const SECCIONES = [
  { id: 'propio', titulo: 'Tus videos' },
  { id: 'invitada', titulo: 'Donde participaste' },
  { id: 'perfil', titulo: 'Tus perfiles' },
]

// El id de un video de YouTube, venga como watch?v=, youtu.be/ o shorts/.
export function idYoutube(url) {
  const m = String(url ?? '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/)
  return m ? m[1] : null
}

const FUENTES = [
  [/youtube\.com|youtu\.be/, 'YouTube'], [/(^|\.)x\.com|twitter\.com/, 'X'], [/instagram\.com/, 'Instagram'],
  [/linkedin\.com/, 'LinkedIn'], [/tiktok\.com/, 'TikTok'],
]

// De dónde es un link y, si es un video de YouTube, su miniatura.
export function leerLink(url) {
  const limpio = String(url ?? '').trim()
  let host = ''
  try { host = new URL(limpio).hostname.replace(/^www\./, '') } catch { return null }
  const fuente = FUENTES.find(([re]) => re.test(host))?.[1] ?? host
  const id = idYoutube(limpio)
  return { url: limpio, fuente, miniatura: id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null }
}

// Las piezas agrupadas por sección, lo más nuevo primero (sin año, al final).
export function agruparGaleria(items) {
  return SECCIONES.map(s => ({
    ...s,
    items: items.filter(i => i.tipo === s.id).sort((a, b) => (b.anio ?? 0) - (a.anio ?? 0) || a.titulo.localeCompare(b.titulo)),
  }))
}
