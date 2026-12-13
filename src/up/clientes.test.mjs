import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filtrarClientes, contarPorEstado, busquedas, linkMail, linkWhatsapp, aCsv } from './clientes.mjs'

const lista = [
  { nombre: 'B', estado: 'nuevo', puntaje: 10, rubro: 'gimnasios', ciudad: 'Rosario' },
  { nombre: 'A', estado: 'nuevo', puntaje: 30, rubro: 'bares', ciudad: 'Córdoba' },
  { nombre: 'C', estado: 'cliente', puntaje: 50, rubro: 'gimnasios', ciudad: 'Rosario' },
]

test('filtrarClientes ordena por puntaje y filtra por búsqueda', () => {
  assert.deepEqual(filtrarClientes(lista, 'nuevo').map(c => c.nombre), ['A', 'B'])
  assert.deepEqual(filtrarClientes(lista, 'nuevo', 'gimnasios|Rosario').map(c => c.nombre), ['B'])
})

test('contarPorEstado y busquedas', () => {
  assert.equal(contarPorEstado(lista).nuevo, 2)
  assert.equal(contarPorEstado(lista).descartado, 0)
  assert.deepEqual(busquedas(lista).map(b => b.label), ['bares · Córdoba', 'gimnasios · Rosario'])
})

test('linkMail arma el mailto con asunto y cuerpo', () => {
  assert.equal(linkMail({ emails: [] }), null)
  assert.equal(linkMail({ emails: ['a@b.com'], asunto: 'Hola vos', mensaje: 'Uno\nDos' }), 'mailto:a@b.com?subject=Hola%20vos&body=Uno%0ADos')
})

test('linkWhatsapp usa el de la web o arma el número argentino', () => {
  assert.equal(linkWhatsapp({ redes: { whatsapp: 'https://wa.me/5493411112222' } }), 'https://wa.me/5493411112222')
  assert.equal(linkWhatsapp({ telefono: '0341 15-111-2222', mensaje: 'Hola' }), 'https://wa.me/5493411112222?text=Hola')
  assert.equal(linkWhatsapp({ telefono: '+34 600 111 222' }), 'https://wa.me/34600111222')
  assert.equal(linkWhatsapp({ telefono: '123' }), null)
})

test('aCsv arma la planilla con encabezados y escapa', () => {
  const csv = aCsv([{ nombre: 'Bar "Uno"; y dos', emails: ['a@b.com'], redes: { instagram: 'https://instagram.com/bar' }, nota: 4.5, resenas: 10, horarios: ['lunes: 9–18', 'martes: 9–18'], faltas: [{ texto: 'Sin web' }], estado: 'nuevo' }])
  const [cab, fila] = csv.slice(1).split('\r\n')
  assert.ok(csv.startsWith('﻿Negocio;Categoría'))
  assert.match(cab, /;Instagram;/)
  assert.match(fila, /^"Bar ""Uno""; y dos";/)
  assert.match(fila, /;4,5;10;/)
  assert.match(fila, /lunes: 9–18 \| martes: 9–18/)
  assert.match(fila, /;Por contactar;/)
})
