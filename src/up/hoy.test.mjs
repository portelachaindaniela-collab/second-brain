import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agrupar, repartir, cuenta, tapaDe, sinDia, textoBajar, leerLink, filasDeSalida, nombreRed, posteosDe, abrirX, paraPegar, publicadas } from './hoy.mjs'

const s = (fecha, titulo, red, mas = {}) => ({ fecha, titulo, red, nombre: '', archivos: [], portada: null, publicada_at: null, ...mas })

test('las redes del mismo día y título son una pieza, en orden fijo', () => {
  const g = agrupar([s('2026-12-29', 'B', 'x'), s('2026-12-28', 'A', 'web'), s('2026-12-28', 'A', 'x')])
  assert.deepEqual(g.map(x => [x.titulo, x.salidas.map(y => y.red)]), [['A', ['x', 'web']], ['B', ['x']]])
})

test('hoy, lo que quedó sin publicar y lo que viene', () => {
  const r = repartir([
    s('2026-12-26', 'Hecha', 'x', { publicada_at: 'z' }), s('2026-12-27', 'A medias', 'x', { publicada_at: 'z' }), s('2026-12-27', 'A medias', 'linkedin'),
    s('2026-12-28', 'Hoy', 'x', { publicada_at: 'z' }), s('2026-12-30', 'Después', 'x'),
  ], '2026-12-28')
  assert.deepEqual([r.hoy, r.atrasadas, r.futuras].map(l => l.map(g => g.titulo)), [['Hoy'], ['A medias'], ['Después']])
  assert.equal(cuenta(r.atrasadas[0].salidas), '1 de 2 publicadas')
})

test('la tapa: la elegida o la primera imagen', () => {
  const img = { ruta: 'a/1.png', tipo: 'image/png' }
  assert.equal(tapaDe({ salidas: [s('f', 't', 'x'), s('f', 't', 'instagram', { archivos: [{ ruta: 'a/v.mp4', tipo: 'video/mp4' }, img] })] }), 'a/1.png')
  assert.equal(tapaDe({ salidas: [s('f', 't', 'instagram', { archivos: [img], portada: 'a/tapa.png' })] }), 'a/tapa.png')
  assert.equal(tapaDe({ salidas: [s('f', 't', 'x')] }), null)
})

test('piezas sin día: solo las elegidas que no se mandaron', () => {
  const p = (id, estados, elegida = true) => ({ id, titulo: id, elegida, up_variantes: estados.map((estado, i) => ({ estado, red: ['web', 'x'][i] })) })
  const r = sinDia([p('a', ['aprobada', 'borrador']), p('b', ['aprobada', 'aprobada']), p('c', ['enviada', 'borrador']), p('d', []), p('e', ['borrador'], false)])
  assert.deepEqual(r.map(x => [x.id, x.estado, x.muestra.red]), [['a', 'Espera tu sí', 'x'], ['b', 'Aprobada, falta el día', 'x']])
})

test('el botón de bajar dice qué baja', () => {
  const i = { tipo: 'image/png' }, v = { tipo: 'video/mp4' }
  assert.deepEqual([[i], [i, i], [v], [v, v], [i, v]].map(textoBajar), ['Bajar la imagen', 'Bajar las 2 imágenes', 'Bajar el video', 'Bajar los 2 videos', 'Bajar los 2 archivos'])
})

test('el link es opcional y tiene que ser una dirección web', () => {
  assert.deepEqual(leerLink('  '), { link: null })
  assert.equal(leerLink('x.com/danielachain/status/1').link, 'https://x.com/danielachain/status/1')
  assert.ok(leerLink('javascript:alert(1)').error)
  assert.ok(leerLink('todavía no').error)
})

test('de la mesa a «Hoy» va lo aprobado, blog incluido', () => {
  const v = (id, red, estado = 'aprobada') => ({ id, red, estado, texto: `t${id}` })
  assert.deepEqual(filasDeSalida([v(1, 'x'), v(2, 'web'), v(3, 'linkedin', 'borrador'), v(4, 'otra')], { titulo: 'T', fecha: '2026-12-29', proyecto: 'pdg' }),
    [{ fecha: '2026-12-29', titulo: 'T', red: 'x', texto: 't1', portada: null, proyecto: 'pdg', variante_id: 1 }, { fecha: '2026-12-29', titulo: 'T', red: 'web', texto: 't2', portada: null, proyecto: 'pdg', variante_id: 2 }])
  assert.equal(nombreRed({ red: 'otra', nombre: 'Newsletter' }), 'Newsletter')
})

test('un hilo se separa en posteos, aunque uno tenga un renglón en blanco', () => {
  assert.deepEqual(posteosDe('1/ Uno\n\n2/ Dos\n\nMás de dos\n\n3/ Tres'), ['Uno', 'Dos\n\nMás de dos', 'Tres'])
  assert.deepEqual(posteosDe('Solo uno.\n\nSigue.'), ['Solo uno.\n\nSigue.'])
  assert.deepEqual(posteosDe(''), [])
  assert.equal(new URL(abrirX('Más & más\n#1')).searchParams.get('text'), 'Más & más\n#1')
})

test('de Instagram y del video se pega solo el caption', () => {
  assert.equal(paraPegar({ red: 'instagram', texto: 'Placa 1. T\nalgo\n\nCaption:\nHola\n\nChau' }), 'Hola\n\nChau')
  assert.equal(paraPegar({ red: 'video', texto: 'Ya es el caption' }), 'Ya es el caption')
  assert.equal(paraPegar({ red: 'linkedin', texto: 'a\n\nCaption:\nb' }), 'a\n\nCaption:\nb')
})

test('publicadas: solo lo que salió, lo último primero y con sus redes en orden', () => {
  const s = (titulo, fecha, red, publicada_at) => ({ titulo, fecha, red, publicada_at })
  const r = publicadas([
    s('Vieja', '2026-10-13', 'x', '2026-10-13T22:20:00Z'),
    s('Nueva', '2026-12-28', 'web', '2026-12-28T19:03:00Z'), s('Nueva', '2026-12-28', 'x', '2026-12-28T19:37:00Z'), s('Nueva', '2026-12-28', 'instagram', null),
    s('Sin salir', '2026-12-29', 'x', null),
  ])
  assert.deepEqual(r.map(g => [g.titulo, g.salidas.map(x => x.red)]), [['Nueva', ['x', 'web']], ['Vieja', ['x']]])
})
