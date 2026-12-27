import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lunesDe, semanaVisible, tituloSemana, redesDelDia, estadoRed, proximoPaso, contar, lista } from './semana.mjs'

const dia = (id, fecha, extra = {}) => ({ id, fecha, redes: ['x', 'instagram'], formato_instagram: 'carrusel', ...extra })

test('lunesDe: el lunes de la semana, también desde un domingo', () => {
  assert.equal(lunesDe('2027-01-06'), '2027-01-04')
  assert.equal(lunesDe('2027-01-04'), '2027-01-04')
  assert.equal(lunesDe('2027-01-10'), '2027-01-04')
  assert.equal(lunesDe('2027-01-01'), '2026-12-28')
})

test('semanaVisible: salta a la semana de la próxima publicación y deja afuera lo salteado', () => {
  const dias = [dia('a', '2026-12-20'), dia('b', '2027-01-04'), dia('c', '2027-01-06', { salteado: true }), dia('d', '2027-01-08'), dia('e', '2027-01-12')]
  const s = semanaVisible(dias, '2026-12-27')
  assert.equal(s.desde, '2027-01-04')
  assert.deepEqual(s.dias.map(d => d.id), ['b', 'd'])
  assert.deepEqual(s.despues.map(d => d.id), ['e'])
  assert.equal(semanaVisible([dia('a', '2026-12-20')], '2026-12-27'), null)
})

test('tituloSemana: mismo mes, meses distintos y un solo día', () => {
  assert.equal(tituloSemana([dia('a', '2027-01-04'), dia('b', '2027-01-08')]), 'Semana del 4 al 8 de enero')
  assert.equal(tituloSemana([dia('a', '2026-12-30'), dia('b', '2027-01-02')]), 'Semana del 30 de diciembre al 2 de enero')
  assert.equal(tituloSemana([dia('a', '2027-01-04')]), 'Semana del 4 de enero')
})

test('redesDelDia: Instagram sin formato no cuenta', () => {
  assert.deepEqual(redesDelDia(dia('a', '2027-01-04', { formato_instagram: 'ninguno' })), ['x'])
})

test('estadoRed: cada estado cae en su grupo', () => {
  const e = (p, fecha = '2027-01-04', envio, auto = false) => estadoRed(p, fecha, '2027-01-04', envio, auto)
  assert.equal(e(null).grupo, 'sin_borrador')
  assert.equal(e({ estado: 'pendiente', texto: '' }).grupo, 'sin_borrador')
  assert.deepEqual(e({ estado: 'pendiente', texto: 'hola' }), { grupo: 'lista', texto: 'Lista para aprobar' })
  assert.equal(e({ estado: 'falta_info' }).texto, 'Te necesita: falta un dato')
  assert.equal(e({ estado: 'revision', texto: 'x' }).grupo, 'necesita')
  assert.deepEqual(e({ estado: 'aprobado', texto: 'x' }, '2027-01-08', { conectada: true, hora: '09:00' }, true), { grupo: 'programada', texto: 'Programada 09:00' })
  assert.equal(e({ estado: 'aprobado', texto: 'x' }, '2027-01-08', { conectada: false, hora: '09:00' }, true).texto, 'Aprobada: ese día se publica a mano')
  assert.equal(e({ estado: 'aprobado', texto: 'x' }).texto, 'Te necesita: se publica a mano')
  assert.equal(e({ estado: 'aprobado', texto: 'x', error_publicacion: 'token' }).texto, 'Te necesita: no se pudo publicar')
  assert.equal(e({ estado: 'publicado', texto: 'x' }).grupo, 'publicada')
})

test('proximoPaso: primero la pregunta, después el revisor, después aprobar', () => {
  const est = ps => Object.fromEntries(['x', 'instagram'].map(r => [r, estadoRed(ps.find(p => p.red === r), '2027-01-08', '2027-01-04', null, false)]))
  const paso = ps => proximoPaso(['x', 'instagram'], ps, est(ps))
  const x = { red: 'x', estado: 'pendiente', texto: 'hola' }
  assert.deepEqual(paso([x, { red: 'instagram', estado: 'falta_info' }]), { tipo: 'responder', red: 'instagram' })
  assert.deepEqual(paso([x, { red: 'instagram', estado: 'revision', texto: 'y' }]), { tipo: 'revisar', red: 'instagram' })
  assert.deepEqual(paso([x, { red: 'instagram', estado: 'aprobado', texto: 'y' }]), { tipo: 'aprobar', red: 'x' })
  assert.deepEqual(paso([]), { tipo: 'generar', red: 'x' })
  assert.deepEqual(paso([{ ...x, estado: 'publicado' }, { red: 'instagram', estado: 'publicado', texto: 'y' }]), { tipo: 'abrir', red: 'x' })
})

test('contar y lista', () => {
  assert.deepEqual(contar([{ grupo: 'necesita' }, { grupo: 'necesita' }, { grupo: 'lista' }, { grupo: 'sin_borrador' }]), { necesita: 2, lista: 1, programada: 0, publicada: 0 })
  assert.equal(lista(['Instagram', 'LinkedIn']), 'Instagram y LinkedIn')
  assert.equal(lista(['X', 'Instagram', 'LinkedIn']), 'X, Instagram y LinkedIn')
  assert.equal(lista(['X']), 'X')
})
