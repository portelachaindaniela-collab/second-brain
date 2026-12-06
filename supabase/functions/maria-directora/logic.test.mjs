import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plantel, leerPlan, siguienteTarea, aplicarResultado, etapaTerminada, leerRevision, pedidoTarea, progreso, resumenDe, validarObjetivo, proveedoresMaria, conBusqueda, faltanTareas, MARIA } from './logic.mjs'

const equipo = plantel([{ clave: 'femina', nombre: 'Femina' }, { clave: 'prospector', nombre: 'P' }, { clave: 'marketing', nombre: 'Marketing', rol: 'r' }, { clave: 'seo-audit', nombre: 'Auditoría SEO', rol: 'r' }])

test('plantel: María primero; sin Femina ni los que necesitan una cuenta', () => {
  assert.deepEqual(equipo.map(a => a.id), [MARIA, 'pdg:marketing', 'pdg:seo-audit'])
})

const plan = leerPlan('```json\n' + JSON.stringify({
  titulo: 'Estrategia 2027', resumen: 'R',
  etapas: [
    { titulo: 'Investigar', tareas: [{ agente: MARIA, encargo: 'Mercado', usa: [] }, { agente: 'pdg:inventado', encargo: 'x', usa: [] }] },
    { titulo: 'Vacía', tareas: [{ agente: 'pdg:otro', encargo: 'y' }] },
    { titulo: 'Contenido', tareas: [{ agente: 'pdg:marketing', encargo: 'Ideas', usa: [1] }, { agente: 'pdg:seo-audit', encargo: 'SEO', usa: ['t1', 4] }] },
  ],
}) + '\n```', equipo)

test('leerPlan: saca agentes que no existen y etapas vacías, y traduce "usa" a ids', () => {
  assert.equal(plan.titulo, 'Estrategia 2027')
  assert.deepEqual(plan.etapas.map(e => e.titulo), ['Investigar', 'Contenido'])
  assert.deepEqual(plan.tareas.map(t => [t.id, t.agente, t.etapa, t.usa]), [['t1', MARIA, 0, []], ['t2', 'pdg:marketing', 1, ['t1']], ['t3', 'pdg:seo-audit', 1, ['t1', 't2']]])
  assert.equal(leerPlan('no es json', equipo), null)
})

test('siguienteTarea respeta lo que cada una usa; aplicarResultado devuelve una vez y después aprueba', () => {
  assert.equal(siguienteTarea(plan).id, 't1')
  let p = aplicarResultado(plan, 't1', { resultado: 'datos', revision: { aprobada: false, nota: 'Faltan fuentes' } })
  assert.equal(p.tareas[0].estado, 'pendiente')
  assert.equal(siguienteTarea(p).id, 't1')
  assert.match(pedidoTarea(p, p.tareas[0], 'obj'), /devolvió para corregir ---\nFaltan fuentes/)
  p = aplicarResultado(p, 't1', { resultado: 'datos 2', revision: { aprobada: false, nota: 'igual' } })
  assert.equal(p.tareas[0].estado, 'hecha')
  assert.equal(etapaTerminada(p, 't1'), 0)
  assert.equal(siguienteTarea(p).id, 't2')
  assert.match(pedidoTarea(p, p.tareas[1], 'obj'), /Lo que ya entregó tu compañero \(trabajadores:maria\) ---\ndatos 2/)
  p = aplicarResultado(p, 't2', { resultado: 'ideas', revision: { aprobada: true } })
  assert.equal(etapaTerminada(p, 't2'), null)
  assert.equal(faltanTareas(p), true)
  p = aplicarResultado(p, 't3', { resultado: 'seo', revision: { aprobada: true } })
  assert.equal(etapaTerminada(p, 't3'), 1)
  assert.equal(siguienteTarea(p), null)
  assert.equal(faltanTareas(p), false)
})

test('leerRevision: sin JSON válido se aprueba', () => {
  assert.deepEqual(leerRevision('{"aprobada":false,"nota":"Más datos"}'), { aprobada: false, nota: 'Más datos' })
  assert.deepEqual(leerRevision('ok'), { aprobada: true, nota: '' })
})

test('progreso y resumen del documento', () => {
  const pr = progreso({ estado: 'trabajando', plan: aplicarResultado(plan, 't1', { resultado: 'x', revision: { aprobada: true } }) })
  assert.equal(pr.hechas, 1)
  assert.equal(pr.total, 3)
  assert.equal(pr.actual.id, 't2')
  assert.deepEqual(pr.etapas.map(e => e.estado), ['hecha', 'pendiente'])
  assert.equal(progreso({ estado: 'terminada', plan }).pct, 100)
  assert.equal(resumenDe('## Resumen\nTodo bien.\n## Diagnóstico\nx'), 'Todo bien.')
})

test('validarObjetivo y proveedores de María', () => {
  assert.equal(validarObjetivo('corto').ok, false)
  assert.equal(validarObjetivo('Estrategia 2027 para fútbol femenino').ok, true)
  const p = proveedoresMaria({ OPENROUTER_API_KEY: 'a', GROQ_API_KEY: 'b' })
  assert.deepEqual(p.map(x => x.nombre), ['openrouter', 'groq'])
  assert.equal(p[0].modelo, 'anthropic/claude-sonnet-5.5')
  assert.equal(conBusqueda(p)[0].modelo, 'anthropic/claude-sonnet-5.5:online')
  assert.equal(conBusqueda(p)[1].modelo, 'openai/gpt-oss-120b')
})
