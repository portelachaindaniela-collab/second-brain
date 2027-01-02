import test from 'node:test'
import assert from 'node:assert/strict'
import { paradasDelDia, posicionBote, contornoIsla, fraseDelDia, alturaRuta, SALIDA_X } from './mapaHoy.mjs'

const t = (h, m = 0) => new Date(2027, 0, 2, h, m).toISOString()
const ms = (h, m = 0) => Date.parse(t(h, m))
const ev = (id, desde, hasta) => ({ id, title: id, starts_at: t(desde), ends_at: hasta ? t(hasta) : null, all_day: false })
const dia = [ev('cena', 19, 21), ev('club', 11, 12), ev('dentista', 15, 16)]

test('paradasDelDia ordena por hora, saca los de todo el día y marca el momento', () => {
  const p = paradasDelDia([...dia, { id: 'feriado', title: 'Feriado', starts_at: t(0), all_day: true }], ms(15, 30))
  assert.deepEqual(p.map(x => [x.evento.id, x.momento]), [['club', 'paso'], ['dentista', 'ahora'], ['cena', 'falta']])
  assert.ok(p[0].x < p[1].x && p[1].x < p[2].x)
})

test('paradasDelDia con más de cuatro muestra desde la última que pasó', () => {
  const siete = [8, 9, 10, 13, 15, 17, 20].map(h => ev(String(h), h))
  const ids = h => paradasDelDia(siete, ms(h)).map(p => p.evento.id)
  assert.deepEqual(ids(7), ['8', '9', '10', '13'])
  assert.deepEqual(ids(12), ['10', '13', '15', '17'])
  assert.deepEqual(ids(23), ['13', '15', '17', '20'])
})

test('las paradas entran en el mapa', () => {
  const p = paradasDelDia([8, 9, 10, 13].map(h => ev(String(h), h)), ms(7))
  assert.ok(p.every(x => x.x > SALIDA_X + 60 && x.x <= 840 && x.y === alturaRuta(x.x)))
})

test('posicionBote: salida, en camino, en una parada y al final', () => {
  const x = (h, m) => posicionBote(paradasDelDia(dia, ms(h, m))).x
  const p = paradasDelDia(dia, ms(8))
  assert.equal(x(8), SALIDA_X)
  assert.equal(x(11, 30), p[0].x)
  assert.equal(x(13), Math.round((p[0].x + p[1].x) / 2))
  assert.ok(x(22) > p[2].x)
  assert.equal(posicionBote([]).x, SALIDA_X)
})

test('contornoIsla es estable para la misma semilla y cambia con otra', () => {
  assert.equal(contornoIsla(100, 100, 50, 3), contornoIsla(100, 100, 50, 3))
  assert.notEqual(contornoIsla(100, 100, 50, 3), contornoIsla(100, 100, 50, 4))
  assert.doesNotMatch(contornoIsla(100, 100, 50, 3), /NaN/)
})

test('fraseDelDia dice qué sigue, o que no queda nada', () => {
  const base = { tareas: 1, mails: 20, hora: iso => `${new Date(iso).getHours()}:00` }
  assert.equal(fraseDelDia({ ...base, eventos: dia, ahora: ms(13) }), 'Lo próximo, a las 15:00: dentista. 1 tarea pendiente y 20 mails sin leer.')
  assert.match(fraseDelDia({ ...base, eventos: dia, ahora: ms(22) }), /^No te queda nada agendado por hoy\./)
  assert.match(fraseDelDia({ ...base, eventos: [], ahora: ms(9) }), /^Mar en calma/)
})
