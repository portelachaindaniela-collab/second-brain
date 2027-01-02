import test from 'node:test'
import assert from 'node:assert/strict'
import { paradasDelProyecto, diasQuieta } from './mapaProyecto.mjs'

const t = (id, done, dia = id) => ({ id, done, touched_at: `2027-01-0${dia}T00:00:00Z` })
test('paradasDelProyecto: últimas hechas y después lo que falta, hasta cuatro', () => {
  const ids = l => paradasDelProyecto(l).map(x => x.id)
  assert.deepEqual(ids([t(1, true), t(2, true), t(3, true), t(4, false), t(5, false), t(6, false)]), [2, 3, 4, 5])
  assert.deepEqual(ids([t(1, true), t(2, true), t(3, true), t(4, true), t(5, true)]), [2, 3, 4, 5])
  assert.deepEqual(ids([t(2, false), t(1, false)]), [1, 2]); assert.deepEqual(ids([]), [])
  assert.deepEqual(ids([t(1, true), t(2, true), t(3, true), t(4, false)]), [1, 2, 3, 4])
})
test('diasQuieta', () => { assert.equal(diasQuieta(t(1, false), Date.parse('2027-01-05T01:00:00Z')), 4); assert.equal(diasQuieta({}), 0) })
