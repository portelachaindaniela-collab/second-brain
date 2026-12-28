import { supabase } from '../supabase.js'

// Los archivos son privados: cada uno se ve con un link que dura una hora.
const BUCKET = 'up-adjuntos'
const UNA_HORA = 3600

export async function linksDe(rutas) {
  const unicas = [...new Set(rutas.filter(Boolean))]
  if (!unicas.length) return { urls: {} }
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unicas, UNA_HORA)
  return error ? { error } : { urls: Object.fromEntries(data.filter(f => f.signedUrl).map(f => [f.path, f.signedUrl])) }
}
