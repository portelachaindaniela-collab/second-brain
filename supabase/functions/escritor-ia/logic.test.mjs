import test from 'node:test'
import assert from 'node:assert/strict'
import { proveedores, validarParrafos, mensajesCorregir, leerCorreccion, limpiarTextos, leerOrden, MAX_LETRAS } from './logic.mjs'
import { ErrorIA } from '../_shared/ia.mjs'

test('los textos privados solo van a Groq, aunque haya otras claves', () => {
  assert.deepEqual(proveedores({ GROQ_API_KEY: 'a', OPENROUTER_API_KEY: 'b', GEMINI_API_KEY_BS67: 'c' }).map(p => p.nombre), ['groq'])
})
test('validarParrafos rechaza lo vacío, lo que no es texto y lo muy largo', () => {
  assert.equal(validarParrafos(['hola']), null)
  for (const mal of [null, [], [1], ['x'.repeat(MAX_LETRAS + 1)]]) assert.ok(validarParrafos(mal))
})
test('leerCorreccion exige la misma cantidad de párrafos', () => {
  assert.deepEqual(leerCorreccion('```json\n{"parrafos":["Hola."]}\n```', 1), ['Hola.'])
  for (const mal of ['hola', '{"parrafos":["a","b"]}', '{"parrafos":[1]}', null]) assert.throws(() => leerCorreccion(mal, 1), ErrorIA)
})
test('el texto viaja como dato', () => {
  assert.deepEqual(JSON.parse(mensajesCorregir(['a "b"'])[1].content), { parrafos: ['a "b"'] })
})
test('leerOrden traduce los números, ignora los inventados y no repite escritos', () => {
  const textos = limpiarTextos([{ id: 'a', titulo: 'A' }, { id: 'b', titulo: 'B', comienzo: 'x'.repeat(9999) }, null])
  assert.equal(textos.length, 2); assert.equal(textos[1].comienzo.length, 600)
  const r = leerOrden('{"capitulos":[{"titulo":" Viajes ","escritos":[1,9]},{"titulo":"Otro","escritos":[1,2]},{"titulo":"Vacío","escritos":[]}]}', textos)
  assert.deepEqual(r, [{ titulo: 'Viajes', ids: ['a'] }, { titulo: 'Otro', ids: ['b'] }])
  assert.throws(() => leerOrden('{}', textos), ErrorIA)
})
