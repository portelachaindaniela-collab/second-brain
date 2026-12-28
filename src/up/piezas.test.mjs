import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mezcla, desvios, partesDe, vistaDe, cortar, ordenarVariantes, planDeEnvio, tipoDeArchivo, mananaIso, estadoMaterial, fechaHoja, detalleHoja } from './piezas.mjs'

const P = pilares => pilares.map(pilar => ({ pilar }))

test('mezcla de pilares en el orden del plan', () => {
  assert.equal(mezcla([]), 'ninguna')
  assert.equal(mezcla(P(['ia', 'deportes', 'deportes', 'proyectos'])), 'deportes 50% · ia 25% · proyectos 25%')
  assert.deepEqual(desvios(P(['deportes', 'deportes', 'deportes', 'deportes'])).map(d => d.pilar), ['deportes', 'ia', 'automatizacion'])
})

test('partes de cada variante', () => {
  assert.deepEqual(partesDe({ red: 'x', contenido: { posts: ['a', 'b'] } }), [{ marca: '1/2', texto: 'a' }, { marca: '2/2', texto: 'b' }])
  assert.equal(partesDe({ red: 'video', contenido: { escenas: [{ texto: 'a' }, { texto: 'b' }, { texto: 'c', fondo: 'tabla' }], caption: 'cap' } })[2].texto, 'c (Fondo: tabla)')
  assert.equal(partesDe({ red: 'video', contenido: { escenas: [{ texto: 'a' }] } })[0].marca, 'Escena 1')
  assert.equal(partesDe({ red: 'instagram', contenido: { placas: [{ titulo: 'T', texto: 'x' }] } })[0].texto, 'T. x')
  assert.deepEqual(partesDe({ red: 'web', texto: 'Título\n\nCuerpo' }).map(p => p.texto), ['Título', 'Cuerpo'])
})

test('orden de las variantes', () => {
  assert.deepEqual(ordenarVariantes([{ red: 'web', nombre: '' }, { red: 'x', nombre: '' }, { red: 'otra', nombre: 'Threads' }]).map(v => v.red), ['x', 'web', 'otra'])
})

const v = (id, red, estado = 'aprobada', nombre = '') => ({ id, red, estado, nombre })
const datos = { pieza: 'Clausura', material: 'Ebook', fecha: '2026-12-28' }

test('envío: un día con LinkedIn, X y carrusel; el reel aparte; web queda afuera', () => {
  const r = planDeEnvio([v(1, 'x'), v(2, 'video'), v(3, 'instagram'), v(4, 'linkedin'), v(5, 'web'), v(6, 'x', 'borrador', '')], datos)
  assert.equal(r.dias.length, 2)
  assert.deepEqual(r.dias[0].calendario, { fecha: '2026-12-28', tema_semana: 'Ebook', tema_dia: 'Clausura', redes: ['linkedin', 'x', 'instagram'], formato_instagram: 'carrusel' })
  assert.deepEqual(r.dias[1].calendario.redes, ['instagram'])
  assert.equal(r.dias[1].calendario.formato_instagram, 'reel')
  assert.deepEqual(r.fuera.map(x => x.id), [5])
})

test('envío: solo el video va como reel; nada aprobado, nada que enviar', () => {
  const r = planDeEnvio([v(2, 'video'), v(1, 'x', 'borrador')], datos)
  assert.equal(r.dias.length, 1)
  assert.equal(r.dias[0].calendario.formato_instagram, 'reel')
  assert.deepEqual(planDeEnvio([v(1, 'x', 'enviada')], datos), { dias: [], fuera: [] })
})

test('archivos y fecha', () => {
  assert.equal(tipoDeArchivo('Ebook.PDF'), 'pdf')
  assert.equal(tipoDeArchivo('notas.md'), 'texto')
  assert.equal(tipoDeArchivo('doc.docx'), null)
  assert.equal(mananaIso(new Date(2026, 11, 31, 12)), '2027-01-01')
})

test('una lectura de más de 5 minutos se cortó', () => {
  const ahora = Date.parse('2026-12-27T21:40:00Z')
  assert.equal(estadoMaterial({ estado: 'leyendo', updated_at: '2026-12-27T21:24:00Z' }, ahora), 'cortado')
  assert.equal(estadoMaterial({ estado: 'leyendo', updated_at: '2026-12-27T21:38:00Z' }, ahora), 'leyendo')
  assert.equal(estadoMaterial({ estado: 'listo', updated_at: '2026-12-27T20:00:00Z' }, ahora), 'listo')
})

test('vista de cada red desde el contenido de la IA', () => {
  assert.deepEqual(vistaDe({ red: 'x', texto: '1/ a\n\n2/ b', contenido: { posts: ['a', 'b'] } }).posts, ['a', 'b'])
  const ig = vistaDe({ red: 'instagram', contenido: { placas: [{ titulo: 'T', texto: 'x' }], caption: 'cap' } })
  assert.deepEqual([ig.placas[0].titulo, ig.caption], ['T', 'cap'])
})

test('vista rearmada desde el texto cuando se editó a mano', () => {
  const ed = { editado: true, posts: ['viejo'] }
  assert.deepEqual(vistaDe({ red: 'x', texto: '1/ nuevo\n\n2/ otro', contenido: ed }).posts, ['nuevo', 'otro'])
  const ig = vistaDe({ red: 'instagram', texto: 'Placa 1. El reto\nSeguir el fútbol.\n\nPlaca 2. Resultado\nTablas.\n\nCaption:\nTexto del caption', contenido: ed })
  assert.deepEqual(ig.placas, [{ titulo: 'El reto', texto: 'Seguir el fútbol.' }, { titulo: 'Resultado', texto: 'Tablas.' }])
  assert.equal(ig.caption, 'Texto del caption')
  const vid = vistaDe({ red: 'video', texto: 'Escena 1. Gancho\n(Fondo: captura)\n\nEscena 2. Cierre\n\nCaption:\nCap', contenido: ed })
  assert.deepEqual(vid.escenas, [{ texto: 'Gancho', fondo: 'captura' }, { texto: 'Cierre', fondo: '' }])
  assert.equal(vid.caption, 'Cap')
  const web = vistaDe({ red: 'web', texto: 'Título\n\nBajada\n\nP1\n\nP2' })
  assert.deepEqual([web.titulo, web.bajada, web.parrafos], ['Título', 'Bajada', ['P1', 'P2']])
})

test('cortar donde LinkedIn e Instagram ponen «ver más»', () => {
  assert.deepEqual(cortar('corto', 10), { visible: 'corto', resto: '' })
  assert.deepEqual(cortar('una frase bastante larga', 12), { visible: 'una frase', resto: 'bastante larga' })
})

test('lo que dice cada hoja de trabajo', () => {
  assert.equal(fechaHoja('2026-12-27T21:38:56Z', 'America/Argentina/Buenos_Aires'), '27 dic, 18:38')
  assert.equal(fechaHoja('2026-12-28T03:05:00Z', 'America/Argentina/Buenos_Aires'), '28 dic, 00:05')
  const ahora = new Date('2026-12-28T12:00:00Z').getTime()
  assert.equal(detalleHoja({ estado: 'listo', propuestas: 8 }), '8 piezas')
  assert.equal(detalleHoja({ estado: 'listo', propuestas: 1 }), '1 pieza')
  assert.equal(detalleHoja({ estado: 'error', propuestas: 0 }), 'no se pudo leer')
  assert.equal(detalleHoja({ estado: 'leyendo', updated_at: '2026-12-28T11:59:00Z' }, ahora), 'leyendo…')
  assert.equal(detalleHoja({ estado: 'leyendo', updated_at: '2026-12-28T11:50:00Z' }, ahora), 'la lectura se cortó')
})
