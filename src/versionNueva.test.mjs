import test from 'node:test'
import assert from 'node:assert/strict'
import { hayVersionNueva } from './versionNueva.mjs'

const html = nombre => `<script type="module" crossorigin src="/second-brain/assets/${nombre}"></script>`
const abierta = 'https://ejemplo.github.io/second-brain/assets/index-BddXhwmR.js'

test('avisa solo si lo publicado es otro archivo', () => {
  assert.equal(hayVersionNueva(abierta, html('index-Nu_e-va1.js')), true)
  assert.equal(hayVersionNueva(abierta, html('index-BddXhwmR.js')), false)
})

test('en desarrollo o si la página vino rara, no avisa', () => {
  assert.equal(hayVersionNueva('http://localhost:5173/src/main.jsx', html('index-abc.js')), false)
  assert.equal(hayVersionNueva(abierta, '<h1>404</h1>'), false)
  assert.equal(hayVersionNueva(undefined, html('index-abc.js')), false)
})
