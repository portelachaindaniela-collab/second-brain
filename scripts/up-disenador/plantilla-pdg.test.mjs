import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerRenglones } from './plantilla-pdg.mjs'

test('reconoce tablas, resultados y texto común', () => {
  const t = leerRenglones('1. Racing Club 38\n2° San Lorenzo — 35 pts\n- 3. River Plate 29')
  assert.equal(t.tipo, 'tabla')
  assert.deepEqual(t.filas[1], { puesto: '2', nombre: 'San Lorenzo', valor: '35', unidad: 'pts' })
  const r = leerRenglones("Lanús 1-0 San Lorenzo\nUnión 0 – 2 Newell's Old Boys")
  assert.equal(r.tipo, 'resultados')
  assert.deepEqual(r.filas[1], { local: 'Unión', gl: '0', gv: '2', visitante: "Newell's Old Boys" })
  assert.equal(leerRenglones('Racing ganó 12 de 15 partidos.\nSolo perdió con Lanús.').tipo, 'texto')
  assert.equal(leerRenglones('1. Una sola fila 38').tipo, 'texto')
})
