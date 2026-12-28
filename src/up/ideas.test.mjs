import test from 'node:test'
import assert from 'node:assert/strict'
import { renglones, creadas, porRed, textosDe, deHoy, hojasDe } from './ideas.mjs'

test('un punto por renglón, sin los vacíos', () => {
  assert.deepEqual(renglones(' uno \n\n dos\n'), ['uno', 'dos'])
  assert.deepEqual(renglones(null), [])
})

test('suma las piezas creadas y deja pasar lo que no tiene número', () => {
  assert.deepEqual(creadas('17 portadas: sin publicar\n1 banner\nVarias pruebas: no cuentan'), {
    piezas: [{ cantidad: 17, que: 'portadas', nota: 'sin publicar' }, { cantidad: 1, que: 'banner', nota: '' }, { cantidad: null, que: 'Varias pruebas: no cuentan', nota: '' }],
    total: 18,
  })
  assert.equal(creadas('').total, 0)
})

test('cuenta por red lo publicado y lo que espera en Hoy', () => {
  const r = porRed([{ red: 'x', publicada_at: '2026-12-28' }, { red: 'x', publicada_at: null }, { red: 'instagram', publicada_at: null }])
  assert.deepEqual(r[0], { red: 'x', publicadas: 1, listas: 1 })
  assert.deepEqual(r[2], { red: 'instagram', publicadas: 0, listas: 1 })
  assert.deepEqual(r[4], { red: 'web', publicadas: 0, listas: 0 })
})

test('cuenta los textos y los que esperan el sí', () => {
  assert.deepEqual(textosDe([{ estado: 'borrador' }, { estado: 'enviada' }, { estado: 'aprobada' }]), { total: 3, esperan: 1 })
})

test('un tema que está en Hoy toma su estado de ahí', () => {
  const salidas = [{ red: 'x', titulo: 'Dispersión de datos', publicada_at: '2026-12-28' }, { red: 'instagram', titulo: 'Dispersión de datos', publicada_at: null }]
  assert.equal(deHoy(' dispersión de datos', 'x', salidas), 'publicado')
  assert.equal(deHoy('Dispersión de datos', 'instagram', salidas), 'listo')
  assert.equal(deHoy('Dispersión de datos', 'web', salidas), null)
  assert.equal(deHoy('', 'x', [{ red: 'x', titulo: '', publicada_at: null }]), null)
})

test('las hojas van en orden y sin la receta', () => {
  assert.deepEqual(hojasDe([{ proyecto: 'receta', orden: 0 }, { proyecto: 'odba', orden: 2 }, { proyecto: 'pdg', orden: 1 }]).map(h => h.proyecto), ['pdg', 'odba'])
})
