import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pasosPublicacion, idsDatosUsados, comoSale } from './publicacionPasos.mjs'

const estados = pasos => pasos.map(p => p.estado)

test('sin borradores: toca elegir los datos y lo demás espera', () => {
  const pasos = pasosPublicacion(['linkedin', 'x'], [])
  assert.deepEqual(estados(pasos), ['actual', 'pendiente', 'pendiente', 'pendiente'])
  assert.equal(pasos[1].detalle, '0 de 2 redes')
})

test('si falta un dato, el primer paso pide atención', () => {
  const pasos = pasosPublicacion(['x'], [{ red: 'x', estado: 'falta_info' }])
  assert.equal(pasos[0].estado, 'atencion')
  assert.equal(pasos[0].detalle, 'Falta un dato: respondé la pregunta')
})

test('con textos sin aprobar, toca aprobar', () => {
  const piezas = [
    { red: 'linkedin', estado: 'pendiente', texto: 'uno', datos_usados: ['a', 'b'] },
    { red: 'x', estado: 'aprobado', texto: 'dos', datos_usados: ['b'] },
  ]
  const pasos = pasosPublicacion(['linkedin', 'x'], piezas)
  assert.deepEqual(estados(pasos), ['listo', 'listo', 'listo', 'actual'])
  assert.equal(pasos[0].detalle, '2 datos de la ficha')
  assert.equal(pasos[3].detalle, '1 de 2 aprobadas')
})

test('lo que marcó el revisor se nombra por red', () => {
  const piezas = [{ red: 'linkedin', estado: 'revision', texto: 'uno' }, { red: 'x', estado: 'pendiente', texto: 'dos' }]
  const pasos = pasosPublicacion(['linkedin', 'x'], piezas)
  assert.equal(pasos[1].estado, 'atencion')
  assert.equal(pasos[1].detalle, 'El revisor marcó LinkedIn')
  assert.equal(pasos[3].estado, 'pendiente')
})

test('todo aprobado queda listo', () => {
  const pasos = pasosPublicacion(['x'], [{ red: 'x', estado: 'publicado', texto: 'uno' }])
  assert.deepEqual(estados(pasos), ['listo', 'listo', 'listo', 'listo'])
  assert.equal(pasos[3].detalle, 'Aprobada')
})

test('los datos usados no se repiten', () => {
  assert.deepEqual(idsDatosUsados([{ datos_usados: ['a', 'b'] }, { datos_usados: null }, { datos_usados: ['b', 'c'] }]), ['a', 'b', 'c'])
})

test('cómo sale cada red después de aprobarla', () => {
  assert.equal(comoSale('x', { automatica: false }, '2027-01-04', '2027-01-04').sola, false)
  assert.match(comoSale('x', { automatica: false }, '2027-01-04', '2027-01-04').texto, /X se publica a mano/)
  assert.match(comoSale('linkedin', { automatica: true, conectada: true, hora: '09:00' }, '2027-01-03', '2027-01-04').texto, /ya pasó/)
  assert.match(comoSale('linkedin', { automatica: true, conectada: false, hora: '09:00' }, '2027-01-08', '2027-01-04').texto, /conectá LinkedIn/)
  assert.match(comoSale('linkedin', { automatica: true, conectada: true, hora: null }, '2027-01-08', '2027-01-04').texto, /elegí un horario/)
  assert.deepEqual(comoSale('linkedin', { automatica: true, conectada: true, hora: '09:00' }, '2027-01-08', '2027-01-04'), { sola: true, texto: 'Al aprobarla, sale sola ese día a las 09:00.' })
  assert.equal(comoSale('linkedin', { automatica: true, conectada: true, hora: '09:00' }, '2027-01-04', '2027-01-04').texto, 'Al aprobarla, sale sola hoy a las 09:00.')
})
