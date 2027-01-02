import { test } from 'node:test'
import assert from 'node:assert/strict'
import { porDia, topRemitentes, tareasPorProyecto, sitiosRevisados, corridasPorHora, inicioDelDia } from './hoyGraficos.mjs'

const local = (h, m = 0, dia = 4) => new Date(2026, 9, dia, h, m).getTime()
const ahora = local(15)

test('porDia: cuenta por día desde un inicio de día', () => {
  const desde = inicioDelDia(ahora)
  const items = [{ f: new Date(local(9)).toISOString() }, { f: new Date(local(23)).toISOString() }, { f: new Date(local(10, 0, 5)).toISOString() }, { f: new Date(local(10, 0, 20)).toISOString() }]
  const r = porDia(items, i => i.f, desde, 3)
  assert.deepEqual(r.map(d => [d.dia, d.n]), [[4, 2], [5, 1], [6, 0]])
  assert.equal(r[0].etiqueta, 'dom')
})

test('topRemitentes, tareasPorProyecto', () => {
  assert.deepEqual(topRemitentes([{ from_name: 'LinkedIn' }, { from_name: 'LinkedIn' }, { from_addr: 'a@b.com' }], 2), [['LinkedIn', 2], ['a@b.com', 1]])
  const p = [{ id: 'p1', name: 'Morón', color: '#f00' }]
  assert.deepEqual(tareasPorProyecto([{ project_id: 'p1' }, { project_id: null }, { project_id: 'p1' }], p).map(x => [x.nombre, x.n]), [['Morón', 2], ['Sin proyecto', 1]])
})

test('sitiosRevisados: del último reporte de sitios, con la latencia', () => {
  const reportes = [{ agente: 'monitor_sitios', detalle: { sitios: [{ nombre: 'Portfolio', nivel: 'ok', chequeos: [{ tipo: 'sitio online', latencia_ms: 66 }] }, { nombre: 'Caído', nivel: 'error', chequeos: [] }] } }]
  assert.deepEqual(sitiosRevisados(reportes).map(s => [s.nombre, s.nivel, s.latencia]), [['Portfolio', 'ok', 66], ['Caído', 'error', null]])
  assert.deepEqual(sitiosRevisados([]), [])
})

test('corridasPorHora: 24 horas, ok y errores aparte', () => {
  const h = 3_600_000, ahora = local(15, 30)
  const r = corridasPorHora([{ iniciado_at: new Date(ahora - 10 * 60_000).toISOString(), estado: 'ok' }, { iniciado_at: new Date(ahora - 2 * h).toISOString(), estado: 'error' }, { iniciado_at: new Date(ahora - 30 * h).toISOString(), estado: 'ok' }], ahora)
  assert.equal(r.length, 24)
  assert.equal(r[23].ok, 1)
  assert.equal(r[21].error, 1)
})
