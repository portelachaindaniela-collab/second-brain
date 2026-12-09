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

test('rutina semanal: toca lo de hoy desde las 9 y lo atrasado de la semana, sin repetir ni retirados', async () => {
  const { rutinasPendientes, semanaBA, pedidoRutina, RUTINAS } = await import('./logic.mjs')
  // martes 9/12/2026 10:00 en Buenos Aires
  const martes10 = new Date('2026-12-08T13:00:00Z')
  assert.deepEqual(semanaBA(martes10), { dia: 2, hora: 10, lunes: '2026-12-07', desde: '2026-12-07T03:00:00.000Z' })
  const equipo = ['marketing-plan', 'copywriting', 'video', 'prospector']
  assert.deepEqual(rutinasPendientes({ equipo, hechas: ['prospector'], ahora: martes10 }).map(r => r.clave), ['marketing-plan', 'copywriting'])
  // martes 8:00: lo del lunes sí, lo del martes todavía no
  assert.deepEqual(rutinasPendientes({ equipo, ahora: new Date('2026-12-08T11:00:00Z') }).map(r => r.clave), ['marketing-plan', 'prospector'])
  // sábado: nada
  assert.deepEqual(rutinasPendientes({ equipo, ahora: new Date('2026-12-12T15:00:00Z') }), [])
  assert.ok(!rutinasPendientes({ equipo: ['seo-audit'], ahora: martes10 }).length)
  assert.match(pedidoRutina(RUTINAS[0]), /^Rutina semanal: /)
})

test('resumen de la semana: uno por agente, con lo principal y cuántos dejaron piezas', async () => {
  const { resumenSemana } = await import('./logic.mjs')
  assert.equal(resumenSemana([]), null)
  const r = resumenSemana([
    { agente: 'copywriting', pedido: 'Rutina semanal: Escribí los posts', texto: '## Posts\nTres posts sobre datos del fútbol femenino para LinkedIn y X.\n\n📅 Quedó en el calendario de UP para que lo apruebes: LinkedIn el 10/12.' },
    { agente: 'video', pedido: 'Armá un reel', texto: 'Un reel de 5 escenas sobre la Primera A femenina y sus números.' },
  ], { copywriting: 'Redacción publicitaria' })
  assert.match(r.cuerpo, /2 trabajos en PDG \(1 con piezas/)
  assert.match(r.cuerpo, /### Redacción publicitaria \(1\)\n- Escribí los posts/)
  assert.match(r.cuerpo, /### video \(1\)/)
})

test('tareas de las reuniones: las hace el agente que escribe; lo técnico, mandar o configurar no', async () => {
  const { tareaHacible, pedidoDeTarea } = await import('./logic.mjs')
  const equipo = ['copywriting', 'video', 'femina']
  const t = (responsable, tarea, estado = 'pendiente') => ({ responsable, tarea, estado })
  assert.deepEqual(tareaHacible(t('pdg:copywriting', 'Escribir 3 posts sobre la final'), equipo), { tipo: 'pdg', clave: 'copywriting' })
  assert.deepEqual(tareaHacible(t('trabajadores:maria', 'Investigar ligas femeninas de Europa'), equipo), { tipo: 'maria' })
  assert.equal(tareaHacible(t('pdg:copywriting', 'Escribir posts', 'hecha'), equipo), null)
  assert.equal(tareaHacible(t('pdg:femina', 'Cargar prospectos'), equipo), null)
  assert.equal(tareaHacible(t('pdg:product-marketing', 'Escribir mensaje'), equipo), null, 'no está en el equipo')
  assert.equal(tareaHacible(t('up:disenador', 'Diseñar placas'), equipo), null)
  for (const tecnica of ['Reactivar la GitHub Action del Diseñador', 'Actualizar configuración de Google Sync', 'Enviar invitación para la reunión', 'Crear cuenta Femina en el sistema', 'Integrar 15 feeds RSS'])
    assert.equal(tareaHacible(t('trabajadores:maria', tecnica), equipo), null, tecnica)
  assert.match(pedidoDeTarea({ tarea: 'Escribir posts', vence: '2026-12-10' }), /^Tarea de la reunión: Escribir posts \(vence 2026-12-10\)/)
})
