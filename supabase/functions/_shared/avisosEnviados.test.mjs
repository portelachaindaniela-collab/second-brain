import { test } from 'node:test'
import assert from 'node:assert/strict'
import { huellaAviso, yaAvisado } from './avisosEnviados.mjs'

test('huellaAviso: el mismo problema con otros números da la misma huella', () => {
  assert.equal(huellaAviso(['3 errores 5xx en 24 h']), huellaAviso(['12 errores 5xx en 24 h']))
  assert.equal(huellaAviso(['el sitio no responde (503)']), huellaAviso(['el sitio no responde (502)']))
})

test('huellaAviso: no importa el orden ni las mayúsculas; sin problemas no hay huella', () => {
  assert.equal(huellaAviso(['B falla', 'a falla']), huellaAviso(['A falla', 'b falla']))
  assert.notEqual(huellaAviso(['a falla']), huellaAviso(['a falla', 'b falla']))
  assert.equal(huellaAviso([]), '')
  assert.equal(huellaAviso(['', null]), '')
})

test('yaAvisado: solo cuenta la misma huella dentro de la ventana', () => {
  const ahora = Date.parse('2026-12-04T12:00:00Z')
  const previos = [
    { huella: 'a', enviado: '2026-12-04T02:00:00Z' },
    { huella: 'b', enviado: '2026-12-02T12:00:00Z' },
  ]
  assert.equal(yaAvisado(previos, 'a', { ahora }), true)
  assert.equal(yaAvisado(previos, 'b', { ahora }), false)
  assert.equal(yaAvisado(previos, 'c', { ahora }), false)
  assert.equal(yaAvisado(previos, 'a', { ahora, horas: 6 }), false)
  assert.equal(yaAvisado(previos, '', { ahora }), false)
  assert.equal(yaAvisado(undefined, 'a', { ahora }), false)
})
