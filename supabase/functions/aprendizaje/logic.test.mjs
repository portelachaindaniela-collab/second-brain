import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ErrorIA, pasaAlRespaldo, tokensEstimados, LIMITE_TOKENS_GROQ } from '../_shared/ia.mjs'
import {
  proveedores, limpiarHandle, leerPegado, postDeFx, postDeOembed, lunesDe, topePorPost, mensajesResumen, leerResumen, avisoAprendizaje, MAX_POSTS,
} from './logic.mjs'

const posts = [
  { handle: 'uno', texto: 'Primer post', url: 'https://x.com/uno/status/1' },
  { handle: 'dos', texto: 'Segundo post', url: null },
]
const preguntas = ['¿A?', '¿B?', '¿C?']

test('Groq primero, Gemini de respaldo y nunca OpenRouter (es pago)', () => {
  const p = proveedores({ GROQ_API_KEY: 'a', OPENROUTER_API_KEY: 'b', GEMINI_API_KEY_BS67: 'c' })
  assert.deepEqual(p.map(x => x.nombre), ['groq', 'gemini'])
})

test('limpiarHandle acepta arroba, nombre o link y rechaza lo demás', () => {
  assert.equal(limpiarHandle(' @santtiagom_ '), 'santtiagom_')
  assert.equal(limpiarHandle('https://x.com/alvarombt?s=20'), 'alvarombt')
  assert.equal(limpiarHandle('dos palabras'), null)
  assert.equal(limpiarHandle(''), null)
})

test('leerPegado separa el link del texto', () => {
  assert.deepEqual(leerPegado('https://twitter.com/uno/status/123?s=20&t=abc'), { link: { handle: 'uno', id: '123', url: 'https://x.com/uno/status/123' }, texto: '' })
  assert.deepEqual(leerPegado('Un hilo\nhttps://x.com/uno/status/123\nsegunda parte').texto, 'Un hilo\n\nsegunda parte')
  assert.equal(leerPegado('https://x.com/i/status/9').link.handle, null)
  assert.equal(leerPegado('https://x.com/i/web/status/9').link.handle, null)
  assert.deepEqual(leerPegado(' solo texto '), { link: null, texto: 'solo texto' })
  assert.equal(leerPegado('https://otrositio.com/uno/status/123').link, null)
})

test('se lee un post de FxTwitter y del servicio oficial', () => {
  assert.deepEqual(postDeFx({ tweet: { text: 'Hola', author: { screen_name: 'uno' } } }), { handle: 'uno', texto: 'Hola', cortado: false })
  assert.equal(postDeFx({ code: 404 }), null)
  const html = '<blockquote><p lang="es" dir="ltr">L&#39;idea &amp; <a href="x">link</a><br>sigue…</p>&mdash; Uno</blockquote>'
  assert.deepEqual(postDeOembed({ html, author_url: 'https://x.com/uno' }), { handle: 'uno', texto: "L'idea & link\nsigue…", cortado: true })
  assert.equal(postDeOembed(null), null)
})

test('si el post es un artículo de X, trae también el artículo y respeta el tope', () => {
  const tweet = (blocks) => ({ tweet: { text: 'Escribí esto', author: { screen_name: 'uno' }, article: { title: 'Título', content: { blocks } } } })
  assert.equal(postDeFx(tweet([{ text: 'Uno.' }, { text: ' ' }, { text: 'Dos.' }])).texto, 'Escribí esto\nTítulo\nUno.\nDos.')
  assert.equal(postDeFx(tweet([{ text: 'x'.repeat(30000) }])).texto.length, 20000)
  assert.equal(postDeFx({ tweet: { text: 'Hola', author: { screen_name: 'uno' }, article: null } }).texto, 'Hola')
})

test('la semana va de lunes a domingo en hora de Argentina', () => {
  assert.equal(lunesDe(Date.parse('2027-01-03T13:00:00Z')), '2026-12-28') // domingo 10:00
  assert.equal(lunesDe(Date.parse('2027-01-04T02:59:00Z')), '2026-12-28') // domingo 23:59
  assert.equal(lunesDe(Date.parse('2027-01-04T03:00:00Z')), '2027-01-04') // lunes 00:00
})

test('los posts cortos van enteros y se recortan solo los largos', () => {
  assert.equal(topePorPost([10, 20], 100), Infinity)
  assert.equal(topePorPost([10, 500], 100), 90)
  assert.equal(topePorPost([500, 500], 100), 50)
})

test('el pedido numera los posts y entra siempre en el límite de Groq', () => {
  assert.match(mensajesResumen(posts)[1].content, /\[1\] @uno\nPrimer post\n\n\[2\] @dos\nSegundo post/)
  const muchos = Array.from({ length: MAX_POSTS }, () => ({ handle: 'cuenta_larga_15', texto: 'x'.repeat(20000) }))
  assert.ok(tokensEstimados(mensajesResumen(muchos)) + 1500 <= LIMITE_TOKENS_GROQ)
})

test('leerResumen pone la cuenta y el link del post, no los que diga la IA', () => {
  const r = leerResumen('```json\n' + JSON.stringify({ ideas: [{ post: 2, texto: 'B', url: 'https://malo.com' }, { post: 1, texto: 'A' }, { post: 9, texto: 'inventada' }], preguntas }) + '\n```', posts)
  assert.deepEqual(r, { ideas: [{ texto: 'B', handle: 'dos', url: null }, { texto: 'A', handle: 'uno', url: 'https://x.com/uno/status/1' }], preguntas })
})

test('leerResumen deja como mucho 5 ideas cortas y 3 preguntas', () => {
  const ideas = Array.from({ length: 7 }, () => ({ post: 1, texto: 'palabra '.repeat(100) }))
  const r = leerResumen(JSON.stringify({ ideas, preguntas: [...preguntas, '¿D?'] }), posts)
  assert.equal(r.ideas.length, 5)
  assert.equal(r.preguntas.length, 3)
  assert.ok(r.ideas.every(i => i.texto.length <= 241 && i.texto.endsWith('…')))
})

test('una respuesta que no sirve pasa a la IA de respaldo', () => {
  for (const malo of ['', 'no es json', '{"ideas":[]}', JSON.stringify({ ideas: [{ post: 1, texto: 'A' }], preguntas: ['¿A?'] })]) {
    assert.throws(() => leerResumen(malo, posts), e => e instanceof ErrorIA && pasaAlRespaldo(e.info))
  }
})

test('el aviso sale solo los lunes y solo si el resumen es de la semana que terminó', () => {
  const lunes = Date.parse('2027-01-04T11:30:00Z')
  const resumen = { semana: '2026-12-28', ideas: [{}, {}] }
  assert.equal(avisoAprendizaje(resumen, lunes), 'Hay un resumen nuevo de aprendizaje, con 2 ideas para repasar.')
  assert.equal(avisoAprendizaje(resumen, lunes + 24 * 3600_000), null)
  assert.equal(avisoAprendizaje(resumen, lunes - 24 * 3600_000), null)
  assert.equal(avisoAprendizaje({ ...resumen, semana: '2026-12-21' }, lunes), null)
  assert.equal(avisoAprendizaje(null, lunes), null)
})
