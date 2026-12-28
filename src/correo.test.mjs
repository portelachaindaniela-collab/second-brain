import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hilos, filtrar, sinLeer, destinatarios, nombreDe, cuando } from './correo.mjs'

const correos = [
  { id: 1, de: 'trabajadores:maria', para: 'daniela', asunto: 'Misión: plan', cuerpo: 'Plan', hilo_id: null, mision_id: 7, leido: true, creado: '2026-12-06T10:00:00Z' },
  { id: 2, de: 'daniela', para: 'trabajadores:maria', asunto: 'Re: Misión: plan', cuerpo: 'Sumá TikTok', hilo_id: 1, mision_id: 7, leido: true, creado: '2026-12-06T11:00:00Z' },
  { id: 3, de: 'trabajadores:maria', para: 'daniela', asunto: 'Misión: terminó etapa', cuerpo: 'Etapa 1', hilo_id: 1, mision_id: 7, leido: false, creado: '2026-12-06T12:00:00Z' },
  { id: 4, de: 'daniela', para: 'pdg:seo-audit', asunto: 'Revisá la vidriera', cuerpo: 'Gracias', hilo_id: null, mision_id: null, leido: true, creado: '2026-12-06T13:00:00Z' },
  { id: 5, de: 'up:redactor', para: 'daniela', asunto: 'Borrador', cuerpo: 'Post sobre ligas', hilo_id: null, mision_id: null, leido: false, creado: '2026-12-06T09:00:00Z' },
]

test('hilos: agrupa por la raíz, el más nuevo primero, con quién y cuántos sin leer', () => {
  const h = hilos(correos)
  assert.deepEqual(h.map(x => x.raiz), [4, 1, 5])
  const mision = h.find(x => x.raiz === 1)
  assert.equal(mision.asunto, 'Misión: plan')
  assert.equal(mision.conQuien, 'trabajadores:maria')
  assert.equal(mision.sinLeer, 1)
  assert.equal(mision.mision_id, 7)
  assert.deepEqual(mision.mensajes.map(m => m.id), [1, 2, 3])
  assert.equal(h[0].conQuien, 'pdg:seo-audit')
})

test('filtrar por recibidos, enviados, misiones y texto', () => {
  const h = hilos(correos)
  assert.deepEqual(filtrar(h, 'recibidos').map(x => x.raiz), [1, 5])
  assert.deepEqual(filtrar(h, 'enviados').map(x => x.raiz), [4, 1])
  assert.deepEqual(filtrar(h, 'misiones').map(x => x.raiz), [1])
  assert.deepEqual(filtrar(h, 'recibidos', 'ligas').map(x => x.raiz), [5])
  assert.equal(sinLeer(correos), 2)
})

test('destinatarios: María primero; los de marketing de PDG aparte', () => {
  const d = destinatarios({ trabajadores: [{ clave: 'canillita', nombre: 'Canillita' }, { clave: 'maria', nombre: 'María' }], pdg: [{ clave: 'marketing', nombre: 'Marketing', orden: 5 }, { clave: 'seo-audit', nombre: 'Auditoría SEO', orden: 105 }] })
  assert.equal(d[0].id, 'trabajadores:maria')
  assert.equal(d.find(x => x.id === 'pdg:seo-audit').equipo, 'Marketing de PDG')
  assert.equal(d.find(x => x.id === 'pdg:marketing').equipo, 'PDG comercial')
  assert.ok(!d.some(x => x.id.startsWith('up:')), 'los de UP ya no están')
  assert.equal(nombreDe('daniela'), 'Vos')
  assert.equal(nombreDe('pdg:seo-audit', { 'pdg:seo-audit': 'Auditoría SEO' }), 'Auditoría SEO')
})

test('cuando', () => {
  const ahora = new Date('2026-12-06T15:00:00Z').getTime()
  assert.equal(cuando('2026-12-06T14:58:00Z', ahora), 'hace 2 min')
  assert.equal(cuando('2026-12-06T12:00:00Z', ahora), '09:00')
  assert.equal(cuando('2026-12-05T12:00:00Z', ahora), 'ayer 09:00')
})
