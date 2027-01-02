import test from 'node:test'
import assert from 'node:assert/strict'
import { armarLibro, correr, textoDe, htmlDelLibro, mismoTitulo } from './libro.mjs'

const docs = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }, { id: 'd', title: 'D' }]
const caps = [{ id: '2', titulo: 'Dos', orden: 2, created_at: 'x' }, { id: '1', titulo: 'Uno', orden: 1, created_at: 'x' }]

test('armarLibro ordena capítulos y escritos; lo que no tiene lugar queda suelto', () => {
  const l = armarLibro(docs, caps, { a: { capitulo_id: '1', orden: 2 }, b: { capitulo_id: '1', orden: 1 }, c: { capitulo_id: 'borrado', orden: 1 } })
  assert.deepEqual(l.capitulos.map(c => [c.titulo, c.docs.map(d => d.id)]), [['Uno', ['b', 'a']], ['Dos', []]])
  assert.deepEqual(l.sueltos.map(d => d.id), ['c', 'd'])
})
test('correr mueve un lugar y no se pasa de los bordes', () => {
  assert.deepEqual(correr(docs, 'b', -1).map(d => d.id), ['b', 'a', 'c', 'd'])
  assert.equal(correr(docs, 'a', -1), null); assert.equal(correr(docs, 'd', 1), null); assert.equal(correr(docs, 'x', 1), null)
})
test('textoDe separa párrafos', () => {
  const p = (...t) => ({ type: 'paragraph', content: t.map(text => ({ type: 'text', text })) })
  assert.equal(textoDe({ type: 'doc', content: [p('Hola ', 'vos'), { type: 'paragraph' }, p('Chau')] }), 'Hola vos\n\nChau')
  assert.equal(textoDe(null), '')
})
test('htmlDelLibro escapa los títulos', () => {
  const h = htmlDelLibro('Mi <libro>', [{ titulo: 'A & B', docs: [{ title: '<script>' }] }], () => '<p>ok</p>')
  assert.ok(h.includes('Mi &lt;libro&gt;') && h.includes('A &amp; B') && !h.includes('<script>') && h.includes('<p>ok</p>'))
  assert.ok(mismoTitulo(' Viajes', 'viajes '))
})
