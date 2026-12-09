import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ultimasPorAction, cambios, recortarLog, leerExplicacion, pedidoArreglo, mensajesExplicar } from './logic.mjs'

const run = (id, path, conclusion, created_at, status = 'completed') => ({ id, path: `.github/workflows/${path}`, name: path.replace('.yml', ''), status, conclusion, created_at, html_url: `https://github.com/x/runs/${id}` })

test('la última corrida terminada de cada Action, sin las canceladas ni las que siguen corriendo', () => {
  const u = ultimasPorAction([
    run(1, 'up-disenador.yml', 'failure', '2026-12-08T10:00:00Z'),
    run(2, 'up-disenador.yml', 'success', '2026-12-08T11:00:00Z'),
    run(3, 'up-disenador.yml', 'cancelled', '2026-12-08T12:00:00Z'),
    run(4, 'up-disenador.yml', null, '2026-12-08T13:00:00Z', 'in_progress'),
    run(5, 'deploy-pages.yml', 'failure', '2026-12-08T09:00:00Z'),
    run(6, 'deploy-pages.yml', 'timed_out', '2026-12-08T09:30:00Z'),
  ])
  assert.deepEqual(u.map(x => [x.workflow, x.run_id, x.conclusion]).sort(), [['deploy-pages.yml', 6, 'failure'], ['up-disenador.yml', 2, 'success']])
})

test('explica solo las fallas nuevas; si sigue fallando no repite el pedido, y si se arregló limpia la explicación', () => {
  const ult = [
    { workflow: 'a.yml', run_id: 10, conclusion: 'failure' },
    { workflow: 'b.yml', run_id: 20, conclusion: 'failure' },
    { workflow: 'c.yml', run_id: 30, conclusion: 'success' },
    { workflow: 'd.yml', run_id: 40, conclusion: 'success' },
  ]
  const guardadas = [
    { workflow: 'b.yml', run_id: 19, conclusion: 'failure', explicacion: 'ya explicada' },
    { workflow: 'c.yml', run_id: 29, conclusion: 'failure', explicacion: 'x' },
    { workflow: 'd.yml', run_id: 40, conclusion: 'success' },
  ]
  const c = cambios(ult, guardadas)
  assert.deepEqual(c.explicar.map(x => x.workflow), ['a.yml'])
  assert.deepEqual(c.actualizar.map(x => x.workflow), ['b.yml', 'c.yml'])
  assert.equal(c.actualizar.find(x => x.workflow === 'c.yml').explicacion, null)
  assert.ok(!('explicacion' in c.actualizar.find(x => x.workflow === 'b.yml')), 'sigue fallando: se queda la explicación de antes')
})

test('el log queda sin fechas, sin colores y sin la limpieza del final', () => {
  const log = '2026-12-08T20:55:14.6110772Z Cannot install dependencies\n2026-12-08T20:55:14.6174390Z \u001b[31mError: Playwright does not support chromium\u001b[0m\n2026-12-08T20:55:14.64Z Post job cleanup.\n2026-12-08T20:55:14.71Z git version 2.56.1'
  assert.equal(recortarLog(log), 'Cannot install dependencies\nError: Playwright does not support chromium')
  assert.equal(recortarLog('x'.repeat(100), 10).length, 10)
})

test('lee la explicación de la IA y, si no es JSON, deja una igual', () => {
  const e = leerExplicacion('```json\n{"breve":"No se pudo instalar Chromium","explicacion":"GitHub cambió de Ubuntu.","arreglo":"runs-on: ubuntu-24.04"}\n```', 'UP · Diseñador')
  assert.deepEqual(e, { breve: 'No se pudo instalar Chromium', explicacion: 'GitHub cambió de Ubuntu.', arreglo: 'runs-on: ubuntu-24.04' })
  assert.match(leerExplicacion('nada', 'UP · Diseñador').explicacion, /«UP · Diseñador» falló/)
  assert.match(mensajesExplicar({ nombre: 'X', pasos: ['Instalar'], log: 'err' })[1].content, /Pasos que fallaron: Instalar[\s\S]*err/)
})

test('el pedido a Sistemas: programar, del Operador, con la explicación y el final del log', () => {
  const p = pedidoArreglo({ nombre: 'UP · Diseñador', workflow: 'up-disenador.yml', url: 'https://github.com/x/runs/1', explicacion: 'Falló.', arreglo: 'Cambiar runs-on.', log: 'Error: algo' })
  assert.equal(p.agente, 'sistemas:operador')
  assert.equal(p.titulo, 'Arreglar la Action «UP · Diseñador»')
  assert.deepEqual(p.accion, { tipo: 'programar' })
  assert.equal(p.origen, 'operador')
  assert.match(p.detalle, /Falló\.\n\nQué hay que cambiar: Cambiar runs-on\.\n\nAction: up-disenador\.yml \(corrida: https:\/\/github\.com\/x\/runs\/1\)\n\nFinal del log:\nError: algo/)
})
