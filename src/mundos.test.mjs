import test from 'node:test'
import assert from 'node:assert/strict'
import { MENU, mundoDe } from './mundos.mjs'

test('cada pantalla del menú tiene uno de los tres ambientes y no se repite', () => {
  assert.equal(new Set(MENU.map(m => m.id)).size, MENU.length)
  for (const m of MENU) assert.ok(['mar', 'maquinas', 'mural'].includes(m.mundo), m.id)
})

test('mundoDe usa el de la pantalla, y el mar para las que no están en el menú', () => {
  assert.equal(mundoDe('trabajadores'), 'maquinas')
  assert.equal(mundoDe('flujo'), 'mural')
  assert.equal(mundoDe('proyecto'), 'mar')
  assert.equal(mundoDe('mail'), 'mar')
})
