// up-cargar: la vía para que Claude deje en UP las imágenes y los videos que Daniela aprobó. No hay claves fijas: por
// cada archivo se anota en up_permisos_carga la huella de un permiso de un solo uso (vence a los 15 minutos) y la ruta
// exacta donde puede subir.
export const BUCKET = 'up-adjuntos'

export const leerPermiso = body => (/^[A-Za-z0-9_-]{43,128}$/.test(body?.permiso ?? '') ? body.permiso : null)

export async function huella(permiso) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(permiso))
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// Siempre dentro de la carpeta de una dueña, y solo imágenes o videos.
export const rutaValida = ruta => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/hoy\/([\w-]+\/)*[\w-]+\.(png|jpe?g|webp|mp4)$/.test(ruta ?? '')
