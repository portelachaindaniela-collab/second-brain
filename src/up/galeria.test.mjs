import { test } from 'node:test'
import assert from 'node:assert/strict'
import { idYoutube, leerLink, agruparGaleria } from './galeria.mjs'

test('reconoce el video de YouTube en cualquier forma de link', () => {
  assert.equal(idYoutube('https://www.youtube.com/watch?v=J9PhffQm80Q'), 'J9PhffQm80Q')
  assert.equal(idYoutube('https://youtu.be/J9PhffQm80Q?t=10'), 'J9PhffQm80Q')
  assert.equal(idYoutube('https://www.youtube.com/shorts/GxQzDR9zVAE'), 'GxQzDR9zVAE')
  assert.equal(idYoutube('https://www.youtube.com/watch?t=5&v=TVyWOiMy_F4'), 'TVyWOiMy_F4')
  assert.equal(idYoutube('https://x.com/danielachain'), null)
})

test('lee de dónde es un link y arma la miniatura de los videos', () => {
  assert.deepEqual(leerLink(' https://youtu.be/J9PhffQm80Q '), { url: 'https://youtu.be/J9PhffQm80Q', fuente: 'YouTube', miniatura: 'https://i.ytimg.com/vi/J9PhffQm80Q/hqdefault.jpg' })
  assert.equal(leerLink('https://x.com/danielachain').fuente, 'X')
  assert.equal(leerLink('https://ar.linkedin.com/in/alguien').fuente, 'LinkedIn')
  assert.equal(leerLink('https://icdb.tv/stats/1').fuente, 'icdb.tv')
  assert.equal(leerLink('https://icdb.tv/stats/1').miniatura, null)
  assert.equal(leerLink('no es un link'), null)
})

test('agrupa por sección, lo más nuevo primero y lo que no tiene año al final', () => {
  const g = agruparGaleria([
    { tipo: 'propio', titulo: 'B', anio: 2019 }, { tipo: 'propio', titulo: 'A', anio: 2021 },
    { tipo: 'propio', titulo: 'C', anio: null }, { tipo: 'perfil', titulo: 'X', anio: null },
  ])
  assert.deepEqual(g.map(s => s.id), ['propio', 'invitada', 'perfil'])
  assert.deepEqual(g[0].items.map(i => i.titulo), ['A', 'B', 'C'])
  assert.equal(g[1].items.length, 0)
  assert.equal(g[2].items.length, 1)
})
