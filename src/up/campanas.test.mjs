import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paraCalendario, manana, separar, TEMA_SEMANA } from './campanas.mjs'

const c = { marca: 'Nike', campana: 'Corré', que_hicieron: 'Hicieron una app.', idea: 'Lo que aprendí de Nike', fuente_url: 'https://m.com/n', fuente_titulo: 'Adlatina' }

test('una campaña pasa a la Ficha con su fuente y al calendario como idea', () => {
  const r = paraCalendario(c, '2027-01-04')
  assert.deepEqual(r.dato, { grupo: 'Campañas', dato: 'Nike, campaña «Corré»: Hicieron una app.', fuente: 'Adlatina · https://m.com/n' })
  assert.deepEqual(r.dia, { fecha: '2027-01-04', tema_semana: TEMA_SEMANA, tema_dia: 'Lo que aprendí de Nike', redes: ['linkedin', 'x'], formato_instagram: 'ninguno' })
  assert.equal(paraCalendario({ ...c, fuente_titulo: null }, '2027-01-04', ['instagram']).dia.formato_instagram, 'carrusel')
  assert.equal(paraCalendario({ ...c, fuente_titulo: null }, '2027-01-04').dato.fuente, 'https://m.com/n')
})

test('mañana se cuenta en hora de Buenos Aires', () => {
  assert.equal(manana(new Date('2027-01-01T02:00:00Z')), '2027-01-01')
  assert.equal(manana(new Date('2027-01-01T15:00:00Z')), '2027-01-02')
})

test('separa las nuevas de las ya usadas', () => {
  const r = separar([{ estado: 'nueva' }, { estado: 'usada' }, { estado: 'descartada' }])
  assert.equal(r.nuevas.length, 1)
  assert.equal(r.usadas.length, 1)
})
