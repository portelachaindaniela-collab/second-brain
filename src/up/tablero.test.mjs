import { test } from 'node:test'
import assert from 'node:assert/strict'
import { armarTablero, resumenTablero, adondeIr, TRABAJADORES, desdeHechas, comoSeVe } from './tablero.mjs'

const hoy = '2026-12-22'
const t = (trabajador, estado, fecha, extra = {}) => ({ trabajador, estado, fecha, red: 'linkedin', pedido: 'Escribir el post de LinkedIn', ...extra })

test('una columna por trabajador, en el orden del equipo, con los que todavía no trabajan marcados', () => {
  const cols = armarTablero([], hoy)
  assert.deepEqual(cols.map(c => c.id), TRABAJADORES.map(x => x.id))
  assert.deepEqual(cols.filter(c => c.proximamente).map(c => c.id), ['estratega', 'filmmaker', 'editora', 'analista'])
  assert.ok(cols.every(c => c.estado === 'libre' && c.abiertas.length === 0 && c.hechas === 0))
})

test('lo trabado va primero, después lo que está haciendo y después la fila, lo más próximo antes', () => {
  const cols = armarTablero([
    t('redactor', 'esperando', '2026-12-24'),
    t('redactor', 'esperando', '2026-12-23'),
    t('redactor', 'trabajando', '2026-12-25'),
    t('redactor', 'trabada', '2026-12-26'),
    t('redactor', 'hecha', '2026-12-20', { terminada_at: '2026-12-20T10:00:00Z' }),
  ], hoy)
  const r = cols.find(c => c.id === 'redactor')
  assert.deepEqual(r.abiertas.map(x => `${x.estado} ${x.fecha}`), ['trabada 2026-12-26', 'trabajando 2026-12-25', 'esperando 2026-12-23', 'esperando 2026-12-24'])
  assert.equal(r.estado, 'trabada')
  assert.equal(r.hechas, 1)
})

test('solo cuenta lo terminado en la última semana', () => {
  assert.equal(desdeHechas(hoy), '2026-12-15')
  const cols = armarTablero([
    t('publicador', 'hecha', '2026-12-01', { terminada_at: '2026-12-14T23:00:00Z' }),
    t('publicador', 'hecha', '2026-12-15', { terminada_at: '2026-12-15T09:00:00Z' }),
  ], hoy)
  assert.equal(cols.find(c => c.id === 'publicador').hechas, 1)
  assert.equal(cols.find(c => c.id === 'publicador').estado, 'libre')
})

test('el resumen dice primero lo tuyo, después quién está trabado y quién trabajando', () => {
  const cols = armarTablero([
    t('daniela', 'esperando', '2026-12-22', { pedido: 'Responder la pregunta del Redactor' }),
    t('daniela', 'esperando', '2026-12-23', { pedido: 'Aprobar el post de X' }),
    t('redactor', 'trabada', '2026-12-22'),
    t('disenador', 'trabada', '2026-12-22'),
    t('publicador', 'trabajando', '2026-12-22'),
  ], hoy)
  assert.equal(resumenTablero(cols), 'Tenés 2 cosas para hacer. Redactor y Diseñador están trabados. Publicador está trabajando.')
  assert.equal(resumenTablero(armarTablero([t('daniela', 'esperando', hoy)], hoy)), 'Tenés 1 cosa para hacer.')
  assert.equal(resumenTablero(armarTablero([], hoy)), 'Nadie tiene trabajo pendiente.')
})

test('cada tarea tuya lleva a la pantalla donde se resuelve', () => {
  assert.equal(adondeIr(t('daniela', 'esperando', hoy, { pedido: 'Responder la pregunta del Redactor' })), 'preguntas')
  assert.equal(adondeIr(t('daniela', 'esperando', hoy, { pedido: 'Revisar lo que marcó el revisor' })), 'revisor')
  assert.equal(adondeIr(t('daniela', 'esperando', hoy, { pedido: 'Aprobar el post de LinkedIn' })), 'redes')
  assert.equal(adondeIr(t('daniela', 'esperando', hoy, { pedido: 'Publicarlo vos en X y tocar Publicado' })), 'redes')
  assert.equal(adondeIr(t('daniela', 'hecha', hoy, { pedido: 'Aprobar el post de X' })), null)
  assert.equal(adondeIr(t('redactor', 'trabada', hoy)), null)
})

test('si un trabajador lleva más de 30 minutos trabajando sin terminar, se muestra trabado con el motivo', () => {
  const ahora = Date.parse('2026-12-22T15:00:00Z')
  const recien = t('redactor', 'trabajando', hoy, { empezada_at: '2026-12-22T14:40:00Z' })
  assert.equal(comoSeVe(recien, ahora).estado, 'trabajando')
  const colgada = comoSeVe(t('disenador', 'trabajando', hoy, { empezada_at: '2026-12-22T14:25:00Z' }), ahora)
  assert.equal(colgada.estado, 'trabada')
  assert.match(colgada.nota, /Arrancó hace 35 minutos y no terminó/)
  assert.match(comoSeVe(t('disenador', 'trabajando', hoy, { empezada_at: '2026-12-22T10:00:00Z' }), ahora).nota, /hace 5 horas/)
  assert.equal(comoSeVe(t('redactor', 'esperando', hoy), ahora).estado, 'esperando')
  const cols = armarTablero([t('disenador', 'trabajando', hoy, { empezada_at: '2026-12-22T14:25:00Z' })], hoy, ahora)
  assert.equal(cols.find(c => c.id === 'disenador').estado, 'trabada')
})
