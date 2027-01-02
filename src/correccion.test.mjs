import test from 'node:test'
import assert from 'node:assert/strict'
import { armarTandas, diferencias, esCorreccion } from './correccion.mjs'

const aplicar = (texto, cambios) => cambios.flatMap(c => c.partes).sort((a, b) => b.desde - a.desde).reduce((t, p) => t.slice(0, p.desde) + p.despues + t.slice(p.hasta), texto)

test('diferencias junta las palabras seguidas y aplicarlas da el texto corregido', () => {
  const casos = [
    ['hola como estas', 'Hola, ¿cómo estás?'],
    ['ayer fui al club ,y despues volvi a casa', 'Ayer fui al club, y después volví a casa.'],
    ['todo bien', 'Todo bien.'],
    ['dos  espacios aca', 'dos espacios acá'],
    ['línea uno\nlinea dos', 'línea uno\nlínea dos'],
  ]
  for (const [a, b] of casos) {
    const c = diferencias(a, b)
    assert.equal(aplicar(a, c), b)
    for (const x of c) assert.equal(a.slice(x.desde, x.hasta), x.antes)
  }
  assert.deepEqual(diferencias('hola como estas', 'Hola, ¿cómo estás?').map(c => [c.antes, c.despues]), [['hola como estas', 'Hola, ¿cómo estás?']])
  assert.deepEqual(diferencias('igual', 'igual'), [])
  assert.equal(aplicar('es mio. ', diferencias('es mio. ', 'Es mío.')), 'Es mío. ')
  assert.deepEqual(diferencias('uno\ndos', 'uno dos'), [])
})
test('no ofrece cambiar una palabra por otra ni agregar texto', () => {
  assert.deepEqual(diferencias('el auto rojo es mio', 'el vehículo rojo es mío').map(c => c.despues), ['mío'])
  assert.deepEqual(diferencias('fui a casa', 'fui a casa y me acosté a dormir'), [])
  assert.equal(esCorreccion('ola', 'hola'), true)
  assert.equal(esCorreccion('haver', 'a ver'), true)
})
test('armarTandas respeta el máximo, no pierde letras y guarda la posición', () => {
  const largo = 'Una frase corta. '.repeat(40)
  const tandas = armarTandas([{ pos: 1, texto: 'Hola' }, { pos: 10, texto: '' }, { pos: 20, texto: largo }, { pos: 900, texto: '---' }], 200)
  for (const t of tandas) assert.ok(t.reduce((n, x) => n + x.texto.length, 0) <= 200)
  const trozos = tandas.flat()
  assert.equal(trozos[0].pos, 1)
  assert.equal(trozos.slice(1).map(t => t.texto).join(''), largo)
  for (const t of trozos.slice(1)) assert.equal(largo.slice(t.pos - 20, t.pos - 20 + t.texto.length), t.texto)
  assert.deepEqual(armarTandas([]), [])
  assert.equal(armarTandas([{ pos: 0, texto: 'x'.repeat(500) }], 200).flat().map(t => t.texto.length).join(), '200,200,100')
})
