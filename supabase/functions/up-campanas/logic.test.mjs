import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerCampanas, normalizarUrl, parsearJson, mensajesOrdenar, leerFeed, notasParaIA, MAX_POR_SEMANA } from './logic.mjs'

const notas = [
  { titulo: 'Nike lanza Corré', link: 'https://m.com/nike', medio: 'Adlatina' },
  { titulo: 'Spotify Wrapped', link: 'https://m.com/spotify', medio: 'Adweek' },
]
const campana = (nota, extra = {}) => ({ marca: 'Nike', campana: 'Corré', que_hicieron: 'Hicieron algo.', por_que: 'Porque sí.', idea: 'Qué aprendí de Nike', nota, ...extra })

test('normaliza links', () => {
  assert.equal(normalizarUrl('https://www.adlatina.com/campana-nike/).'), 'https://www.adlatina.com/campana-nike')
  assert.equal(normalizarUrl('ftp://x.com'), null)
})

test('el link y el medio salen de la nota elegida; se saltean las incompletas, las inexistentes y las ya guardadas', () => {
  const salida = { campanas: [campana(1), campana(9), campana(2, { idea: '' }), campana('1'), campana(2, { marca: 'Spotify' })] }
  const r = leerCampanas(salida, notas, ['https://m.com/spotify'])
  assert.equal(r.length, 1)
  assert.equal(r[0].fuente_url, 'https://m.com/nike')
  assert.equal(r[0].fuente_titulo, 'Adlatina')
  assert.equal(r[0].nota, undefined)
  assert.deepEqual(leerCampanas({}, notas), [])
})

test(`no guarda más de ${MAX_POR_SEMANA} por semana`, () => {
  const muchas = Array.from({ length: 8 }, (_, i) => ({ titulo: `N${i}`, link: `https://m.com/${i}`, medio: 'M' }))
  assert.equal(leerCampanas({ campanas: muchas.map((_, i) => campana(i + 1)) }, muchas).length, MAX_POR_SEMANA)
})

test('lee JSON aunque venga envuelto y avisa lo ya visto', () => {
  assert.deepEqual(parsearJson('```json\n{"campanas": []}\n```'), { campanas: [] })
  assert.deepEqual(parsearJson('Acá va: {"campanas": []} listo'), { campanas: [] })
  assert.throws(() => parsearJson('nada'), /JSON/)
  assert.match(mensajesOrdenar('x', ['Nike — Corré'])[0].content, /Nike — Corré/)
})

const RSS = `<rss><channel><item><title><![CDATA[Nike lanza «Corré» con IA &amp; más - Adlatina]]></title><link>https://news.google.com/rss/articles/abc?oc=5</link>
<pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate><description>&lt;a href="x"&gt;Nike hizo una app&lt;/a&gt;</description><source url="https://adlatina.com">Adlatina</source></item>
<item><title>Vieja</title><link>https://m.com/vieja</link><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item>
<item><title>Sin link</title></item></channel></rss>`
const ATOM = '<feed><entry><title>Spotify Wrapped</title><link href="https://adweek.com/spotify/"/><updated>2026-12-20T00:00:00Z</updated><summary>Resumen</summary></entry></feed>'

test('lee notas de RSS y Atom', () => {
  const n = leerFeed(RSS, 'Google Noticias')
  assert.equal(n.length, 2)
  assert.deepEqual({ ...n[0], fecha: undefined }, { titulo: 'Nike lanza «Corré» con IA & más - Adlatina', link: 'https://news.google.com/rss/articles/abc?oc=5', medio: 'Adlatina', resumen: 'Nike hizo una app', fecha: undefined })
  const a = leerFeed(ATOM, 'Adweek')
  assert.equal(a[0].link, 'https://adweek.com/spotify')
  assert.equal(a[0].medio, 'Adweek')
})

test('a la IA le llegan las notas recientes numeradas, sin links, sin repetir ni las ya guardadas', () => {
  const ahora = Date.parse('2026-12-27T00:00:00Z')
  const r = notasParaIA([leerFeed(RSS, 'G'), leerFeed(ATOM, 'Adweek'), leerFeed(ATOM, 'Adweek')], ['https://news.google.com/rss/articles/abc?oc=5'], ahora)
  assert.equal(r.texto, '[1] Spotify Wrapped — Adweek\nResumen')
  assert.equal(r.notas[0].link, 'https://adweek.com/spotify')
  assert.equal(notasParaIA([[{ titulo: 'Título largo de la nota', resumen: 'Título largo de la nota Yahoo', link: 'https://y.com', medio: 'Yahoo' }]]).texto, '[1] Título largo de la nota — Yahoo')
})
