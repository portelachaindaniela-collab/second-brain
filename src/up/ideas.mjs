// Lo que calcula la pantalla «Ideas», sin tocar la base. Los textos del plan se guardan de a un punto por renglón.
// El material que se puede hacer con cada tema y en qué estado está. Vacío = de ese tema no se hace.
export const MATERIAL = [['video', 'Video corto'], ['camara', 'Video en cámara'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['x', 'X'], ['web', 'Blog']]
export const ESTADOS = [['', '·'], ['por_hacer', 'Por hacer'], ['espera', 'Te espera'], ['listo', 'Listo'], ['publicado', 'Publicado']]

const REDES = ['x', 'linkedin', 'instagram', 'video', 'web']

export const renglones = texto => (texto ?? '').split('\n').map(r => r.trim()).filter(Boolean)

// «17 portadas: sin publicar» → { cantidad: 17, que: 'portadas', nota: 'sin publicar' }. Si no empieza con un número, no suma.
export function creadas(texto) {
  const piezas = renglones(texto).map(r => {
    const [, n, que, nota = ''] = r.match(/^(\d+)\s+([^:]+)(?::\s*(.*))?$/) ?? [null, null, r]
    return { cantidad: n && Number(n), que, nota }
  })
  return { piezas, total: piezas.reduce((t, p) => t + p.cantidad, 0) }
}

// Cuántas publicaciones salieron en cada red y cuántas esperan en Hoy.
export const porRed = salidas => REDES.map(red => {
  const deRed = salidas.filter(s => s.red === red)
  const publicadas = deRed.filter(s => s.publicada_at).length
  return { red, publicadas, listas: deRed.length - publicadas }
})

export const textosDe = variantes => ({ total: variantes.length, esperan: variantes.filter(v => v.estado === 'borrador').length })

// Si el tema ya está en Hoy con el mismo título, su estado sale de ahí y no hay que marcarlo a mano.
const igual = t => (t ?? '').trim().toLowerCase()
export function deHoy(tema, material, salidas) {
  const suyas = salidas.filter(s => s.red === material && igual(tema) && igual(s.titulo) === igual(tema))
  if (!suyas.length) return null
  return suyas.some(s => s.publicada_at) ? 'publicado' : 'listo'
}

export const hojasDe = planes => planes.filter(p => p.proyecto !== 'receta').sort((a, b) => a.orden - b.orden)
