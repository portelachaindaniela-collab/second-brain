import { test } from 'node:test'
import assert from 'node:assert/strict'
import { largoX } from './largoX.mjs'

test('un link cuenta 23, con o sin https', () => {
  assert.equal(largoX('Hola'), 4)
  assert.equal(largoX('Mirá: danielaportelachain.vercel.app/escritos/como-unifique-los-datos-del-futbol-femenino-argentino'), 6 + 23)
  assert.equal(largoX('https://pointdataglobal.netlify.app/tabla y a.com.ar.'), 23 + 3 + 23 + 1)
})

test('lo que no es un link se cuenta entero', () => {
  assert.equal(largoX('ya pasó los 3.000 datos.Otra'), 28)
  assert.equal(largoX('a…'), 3)
  assert.equal(largoX(null), 0)
})

test('el posteo 3 de «Dispersión» entra en X', () => {
  const p = 'La plataforma valida nombres de clubes, partidos y resultados antes de publicar cualquier tabla, garantizando consistencia y confianza en la información.\n\nLa nota completa está en mi blog: danielaportelachain.vercel.app/escritos/como-unifique-los-datos-del-futbol-femenino-argentino'
  assert.ok(p.length > 280)
  assert.ok(largoX(p) < 280)
})
