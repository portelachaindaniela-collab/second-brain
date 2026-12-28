import { test } from 'node:test'
import assert from 'node:assert/strict'
import { vozDe } from './oficina2d/reunion.mjs'

test('la voz de cada agente en las reuniones es fija', () => {
  assert.deepEqual(vozDe('pdg:femina'), vozDe('pdg:femina'))
  assert.ok(vozDe('pdg:femina').tono >= 0.8 && vozDe('pdg:femina').tono <= 1.28)
})
