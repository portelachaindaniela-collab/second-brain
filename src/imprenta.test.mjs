import test from 'node:test'
import assert from 'node:assert/strict'
import { componer, componerTapa, enRenglones, palabrasDe, lomoCalculado, formatoDe, mm, DATOS_VACIOS } from './imprenta.mjs'

const medir = (_, t, tam) => t.length * tam * 0.45
const cortar = p => p.match(/.{1,3}/g)
const p = (texto, attrs) => ({ type: 'paragraph', attrs, content: texto ? [{ type: 'text', text: texto }] : undefined })
const doc = (...content) => ({ type: 'doc', content })
const largo = 'Una tarde cualquiera caminamos hasta la estación porque nadie quería volver temprano a casa. '
const libro = (capitulos, datos = {}) => componer({ datos: { ...DATOS_VACIOS, titulo: 'Prueba', ...datos }, capitulos, medir, cortar, anio: 2027 })
const textos = h => h.items.filter(i => i.t === 'texto').map(i => i.texto).join(' ')

test('enRenglones no se pasa del ancho, no pierde letras y corta con guion', () => {
  const r = enRenglones(palabrasDe([{ type: 'text', text: largo.repeat(3) + 'https://'.padEnd(200, 'x') }]), { ancho: 180, tam: 11, medir, cortar })
  assert.ok(r.every(l => l.usado <= 180.1))
  const todo = r.flatMap(l => l.palabras.map(w => w.map(z => z.texto).join(''))).join('').replaceAll('-', '')
  assert.equal(todo, (largo.repeat(3) + 'https://'.padEnd(200, 'x')).replace(/\s/g, ''))
  assert.ok(r.some(l => l.palabras.at(-1)[0].texto.endsWith('-')))
})
test('palabrasDe une lo pegado aunque cambie la letra y respeta los saltos', () => {
  const w = palabrasDe([{ type: 'text', text: 'hola mun' }, { type: 'text', text: 'do', marks: [{ type: 'bold' }] }, { type: 'hardBreak' }, { type: 'text', text: 'chau' }])
  assert.deepEqual(w.map(x => x === '\n' ? x : x.map(z => z.texto + ':' + z.fuente).join('+')), ['hola:normal', 'mun:normal+do:negrita', '\n', 'chau:normal'])
})
test('los capítulos arrancan en impar, el índice dice la hoja justa y el total va de a cuatro', () => {
  const caps = Array.from({ length: 12 }, (_, i) => ({ titulo: `Tema ${i}`, docs: [{ titulo: 'Uno', contenido: doc(p(largo.repeat(20 + i * 7)), p(''), p(largo)) }, { titulo: 'Dos', contenido: doc(p(largo.repeat(9))) }] }))
  const l = libro(caps, { dedicatoria: 'Para vos' })
  assert.equal(l.hojas.length % 4, 0)
  l.indice.forEach((c, i) => {
    assert.equal(c.pagina % 2, 1)
    assert.ok(textos(l.hojas[c.pagina - 1]).startsWith(`Capítulo ${i + 1} Tema ${i}`))
    assert.ok(textos(l.hojas[c.pagina - 1]).endsWith(String(c.pagina)))
  })
  const indice = l.hojas.slice(0, l.indice[0].pagina - 1).map(textos).join(' ')
  for (const c of l.indice) assert.match(indice, new RegExp(`(^| )${c.pagina}( |$)`))
  for (const h of l.hojas) for (const i of h.items) assert.ok(i.x >= mm(15) && i.y <= l.alto - mm(10) && i.x + medir('', i.texto ?? '', i.tam) <= l.ancho - mm(15.9), JSON.stringify(i))
})
test('una palabra por renglón no deja líneas sueltas al cambiar de hoja', () => {
  for (let n = 30; n < 42; n++) {
    const l = libro([{ titulo: 'A', docs: [{ titulo: '', contenido: doc(p(largo.repeat(n))) }] }])
    for (const h of l.hojas.slice(l.indice[0].pagina).filter(x => x.numero)) assert.ok(new Set(h.items.map(i => i.y)).size >= 4)
  }
})
test('sin título ni textos no se rompe; listas, citas y separadores entran', () => {
  assert.equal(libro([], { titulo: '' }).hojas.length % 4, 0)
  const l = libro([{ titulo: 'A', docs: [{ titulo: 'A', contenido: doc({ type: 'bulletList', content: [{ type: 'listItem', content: [p('uno')] }] }, { type: 'blockquote', content: [p('cita')] }, { type: 'horizontalRule' }, { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Sub' }] }, p('fin')) }, { titulo: 'B', contenido: null }] }])
  assert.match(textos(l.hojas[l.indice[0].pagina - 1]), /• uno cita \* \* \* Sub fin/)
})
test('la tapa suma contratapa, lomo, tapa y sobrante; el lomo finito va sin título', () => {
  const datos = { ...DATOS_VACIOS, titulo: 'Un título bastante largo para la tapa', contratapa: 'Hola' }
  const t = componerTapa({ datos, paginas: 200, medir })
  assert.ok(Math.abs(t.ancho - mm(2 * 148 + 11 + 10)) < 0.01)
  assert.ok(t.items.some(i => i.giro))
  assert.ok(!componerTapa({ datos, paginas: 40, medir }).items.some(i => i.giro))
  assert.equal(lomoCalculado(200), 11); assert.equal(formatoDe('x').id, 'a5')
})
