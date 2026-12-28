// Lo que calcula la pantalla «Ideas», sin tocar la base. Los textos del plan se guardan de a un punto por renglón.
export const PROYECTOS = [
  { id: 'pdg', nombre: 'Point Data Global' },
  { id: 'odba', nombre: 'ODBA' },
  { id: 'radar', nombre: 'Radar Laboral' },
]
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
