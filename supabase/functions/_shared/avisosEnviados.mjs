// Memoria de lo que ya se le avisó a Daniela por notificación (tabla avisos_enviados). Sirve para no repetirle
// lo mismo: antes de mandar algo, el agente mira si ya mandó ese mismo aviso hace poco.
export const HORAS_MEMORIA = 24

// La huella de un aviso: los problemas que nombra, sin números (que cambian de una vuelta a otra aunque el
// problema sea el mismo, como "3 errores" y "4 errores"), sin mayúsculas y en orden. Sin problemas no hay huella.
export function huellaAviso(problemas = []) {
  const partes = problemas
    .map(p => String(p ?? '').toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return [...new Set(partes)].sort().join(' | ')
}

// ¿Ya se mandó un aviso con esta huella en las últimas `horas`? `previos` son filas de avisos_enviados.
export function yaAvisado(previos = [], huella, { ahora = Date.now(), horas = HORAS_MEMORIA } = {}) {
  if (!huella) return false
  const desde = ahora - horas * 3600_000
  return previos.some(p => p.huella === huella && Date.parse(p.enviado) >= desde)
}

export async function avisosRecientes(admin, ownerId, origen, { ahora = Date.now(), horas = HORAS_MEMORIA } = {}) {
  const { data, error } = await admin.from('avisos_enviados').select('huella,enviado')
    .eq('owner_id', ownerId).eq('origen', origen)
    .gte('enviado', new Date(ahora - horas * 3600_000).toISOString())
  if (error) console.warn('avisos_enviados: no se pudo leer la memoria', error.message)
  return data ?? []
}

// Si no se puede anotar, el aviso igual salió: solo queda el registro en los logs.
export async function anotarAviso(admin, { ownerId, origen, titulo, texto, huella = null }) {
  const { error } = await admin.from('avisos_enviados').insert({ owner_id: ownerId, origen, titulo, texto, huella })
  if (error) console.warn('avisos_enviados: no se pudo anotar el aviso', error.message)
}
