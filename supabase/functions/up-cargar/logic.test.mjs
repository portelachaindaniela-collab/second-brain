import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerPermiso, huella, rutaValida } from './logic.mjs'

test('el permiso tiene que ser largo y sin caracteres raros', () => {
  assert.equal(leerPermiso({ permiso: 'a'.repeat(43) }), 'a'.repeat(43))
  for (const permiso of [undefined, 'corto', 'a'.repeat(42) + '%', ['a'.repeat(43)].concat('b')]) assert.equal(leerPermiso({ permiso }), null)
  assert.equal(leerPermiso(null), null)
})

test('se compara la huella, no el permiso', async () => {
  assert.equal(await huella('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
})

test('solo imágenes y videos dentro de la carpeta de la dueña', () => {
  const d = '00000000-0000-4000-8000-000000000000'
  assert.ok(rutaValida(`${d}/hoy/2026-12-28-dispersion/placa-1.png`))
  for (const r of [`${d}/otra/placa.png`, `${d}/hoy/../x.png`, 'hoy/placa.png', `${d}/hoy/pagina.html`, null]) assert.equal(rutaValida(r), false)
})
