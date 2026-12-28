import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enTramos, desdeBase, seguirTexto, escribirPropia, volverAlEditor, tieneEditor, modoDe, cambiaConElTexto, abrirMesa, avisoDeLargo, contenidoParaCalendario, piezaInicial } from './mesa.mjs'
import { vistaDe } from './piezas.mjs'
import { placasDeTexto, escenasDeTexto } from '../../supabase/functions/up-disenador/logic.mjs'

const BASE = 'San Lorenzo sumó 66 puntos. Nadie hizo más.\n\nSe ve en pointdataglobal.netlify.app y ya pasó los 3.000 datos.'
const deIA = { id: 1, red: 'x', nombre: '', estado: 'borrador', texto: '1/ a\n\n2/ b', contenido: { formato: 'x', posts: ['a', 'b'] }, alertas: ['Ojo'] }

test('los tramos no pasan el máximo ni pierden palabras', () => {
  const largo = 'Una oración de prueba bastante normal. '.repeat(30).trim() + ' ' + 'x'.repeat(400)
  const t = enTramos(largo, 280)
  assert.ok(t.every(p => p.length <= 280))
  assert.equal(t.join('').replace(/\s/g, ''), largo.replace(/\s/g, ''))
  assert.deepEqual(enTramos('', 280), [])
})

test('el texto del medio toma la forma de cada red', () => {
  assert.equal(desdeBase('x', BASE, 'T').contenido.posts.length, 2)
  assert.equal(desdeBase('x', 'Corto.', 'T').texto, 'Corto.')
  assert.deepEqual(desdeBase('video', BASE, 'T').contenido.escenas.map(e => e.texto), ['San Lorenzo sumó 66 puntos.', 'Nadie hizo más.', 'Se ve en pointdataglobal.netlify.app y ya pasó los 3.000 datos.'])
  assert.equal(desdeBase('linkedin', BASE, 'T').texto, BASE)
  assert.equal(vistaDe({ red: 'web', ...desdeBase('web', BASE, 'T') }).titulo, 'T')
  for (const r of ['x', 'video', 'linkedin', 'instagram', 'web']) assert.equal(desdeBase(r, '  ', 'T').texto, '')
})

test('el diseñador y la vista leen igual lo que arma la mesa, también si después se edita', () => {
  const ig = desdeBase('instagram', BASE, 'Título')
  assert.deepEqual(placasDeTexto(ig.texto), { placas: ig.contenido.placas, caption: BASE })
  const editada = vistaDe({ red: 'instagram', texto: ig.texto, contenido: { editado: true } })
  assert.deepEqual([editada.placas, editada.caption], [ig.contenido.placas, BASE])
  const vid = desdeBase('video', BASE, 'T')
  assert.deepEqual(escenasDeTexto(vid.texto).escenas, vid.contenido.escenas)
})

test('se puede volver a la versión del editor después de escribir', () => {
  const sigue = seguirTexto(seguirTexto(deIA, 'uno', 'T'), 'dos', 'T')
  assert.equal(modoDe(sigue), 'texto')
  assert.equal(sigue.texto, 'dos')
  const propia = escribirPropia(sigue, 'solo X')
  assert.equal(modoDe(propia), 'propia')
  assert.deepEqual(vistaDe(propia).posts, ['solo X'])
  const vuelta = volverAlEditor(propia)
  assert.deepEqual([vuelta.texto, vuelta.contenido, vuelta.alertas], [deIA.texto, { ...deIA.contenido, modo: 'editor' }, ['Ojo']])
  assert.equal(tieneEditor({ ...deIA, contenido: { formato: 'x', editado: true } }), false)
})

test('qué cambia al escribir en el medio', () => {
  assert.equal(cambiaConElTexto(deIA), true)
  assert.equal(cambiaConElTexto({ ...deIA, estado: 'aprobada' }), false)
  assert.equal(cambiaConElTexto({ ...deIA, estado: 'enviada' }), false)
  assert.equal(cambiaConElTexto(escribirPropia(deIA, 'z')), false)
  assert.equal(cambiaConElTexto({ ...deIA, contenido: { editado: true } }), false)
})

test('abrir una pieza', () => {
  const pieza = { titulo: 'T', pilar: 'ia', resumen: 'El resumen.' }
  const nueva = abrirMesa(pieza, [])
  assert.equal(nueva.base, 'El resumen.')
  assert.deepEqual(vistaDe(nueva.redes.x).posts, ['El resumen.'])
  const li = { red: 'linkedin', nombre: '', estado: 'borrador', texto: 'Post', contenido: { formato: 'linkedin' } }
  assert.equal(abrirMesa(pieza, [li, deIA]).base, 'Post')
  assert.equal(abrirMesa(pieza, [li, deIA]).redes.x, deIA)
  assert.equal(abrirMesa(pieza, [li, seguirTexto(deIA, 'z', 'T')]).base, 'El resumen.')
})

test('avisos de largo y lo que va al calendario', () => {
  assert.match(avisoDeLargo(seguirTexto(deIA, 'a\n\nb\n\nc\n\nd', 'T')), /4 posts/)
  assert.equal(avisoDeLargo(deIA), '')
  assert.deepEqual(contenidoParaCalendario(seguirTexto(deIA, 'uno', 'T')), { formato: 'x', posts: ['uno'] })
  assert.deepEqual(contenidoParaCalendario(escribirPropia(deIA, 'uno')), { formato: 'x' })
})

test('con qué pieza se abre la hoja', () => {
  const p = (id, ...estados) => ({ id, up_variantes: estados.map(estado => ({ estado })) })
  assert.equal(piezaInicial([p(1), p(2, 'enviada'), p(3, 'borrador')]).id, 3)
  assert.equal(piezaInicial([p(1), p(2, 'enviada')]).id, 2)
  assert.equal(piezaInicial([p(1)]).id, 1)
  assert.equal(piezaInicial([]), null)
})
