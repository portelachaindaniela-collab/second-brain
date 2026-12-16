import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  validarBusqueda, lugarAProspecto, redDeUrl, extraerContactos, unirContactos, diagnosticar, puntaje, validarRedaccion,
  mensajesRedactar, separarMail, SERVICIOS_BASE, consultaPlaces,
} from './logic.mjs'

test('validarBusqueda pide rubro y ciudad', () => {
  assert.equal(validarBusqueda({ rubro: 'g', ciudad: 'Rosario' }).ok, false)
  assert.equal(validarBusqueda({ rubro: 'gimnasios', ciudad: '' }).ok, false)
  const v = validarBusqueda({ rubro: '  gimnasios ', ciudad: 'Rosario', pagina: 'abc' })
  assert.deepEqual(v, { ok: true, rubro: 'gimnasios', ciudad: 'Rosario', pagina: null })
  assert.equal(consultaPlaces(v.rubro, v.ciudad), 'gimnasios en Rosario')
})

test('lugarAProspecto pasa los datos y saltea los cerrados', () => {
  const p = lugarAProspecto({ id: 'P1', displayName: { text: 'Gym Uno' }, formattedAddress: 'Calle 1', nationalPhoneNumber: '0341 1', websiteUri: 'https://gym.com', rating: 4.5, userRatingCount: 30 }, { rubro: 'gimnasios', ciudad: 'Rosario' })
  assert.equal(p.place_id, 'P1')
  assert.equal(p.nombre, 'Gym Uno')
  assert.equal(p.telefono, '0341 1')
  assert.equal(p.resenas, 30)
  assert.equal(p.categoria, null)
  assert.deepEqual(p.horarios, [])
  const q = lugarAProspecto({ id: 'P4', primaryTypeDisplayName: { text: 'Gimnasio' }, regularOpeningHours: { weekdayDescriptions: ['lunes: 8:00–22:00'] }, priceLevel: 'PRICE_LEVEL_MODERATE', businessStatus: 'OPERATIONAL', location: { latitude: -32.9, longitude: -60.6 } }, { rubro: 'r', ciudad: 'c' })
  assert.deepEqual([q.categoria, q.horarios, q.precio, q.situacion, q.lat, q.lng], ['Gimnasio', ['lunes: 8:00–22:00'], '$$', 'Abierto', -32.9, -60.6])
  assert.equal(lugarAProspecto({ id: 'P2', businessStatus: 'CLOSED_PERMANENTLY' }, {}), null)
  assert.equal(lugarAProspecto({ id: 'P3' }, { rubro: 'r', ciudad: 'c' }).nota, null)
})

test('redDeUrl reconoce las redes', () => {
  assert.equal(redDeUrl('https://www.instagram.com/gym'), 'instagram')
  assert.equal(redDeUrl('https://m.facebook.com/gym'), 'facebook')
  assert.equal(redDeUrl('https://wa.me/549341'), 'whatsapp')
  assert.equal(redDeUrl('https://gym.com'), null)
  assert.equal(redDeUrl('no es url'), null)
})

test('extraerContactos saca mails, redes y señales', () => {
  const html = `<html><head><meta name="viewport" content="width=device-width"><meta name="description" content="El mejor gimnasio del barrio sur">
    <script>var x = "foo@sentry.io"</script></head><body>
    <a href="mailto:hola@gym.com?subject=x">Mail</a> info&#64;gym.com logo@2x.png
    <a href="https://instagram.com/gymuno/">IG</a><a href="https://www.facebook.com/sharer/sharer.php?u=x">Compartir</a>
    <a href="https://facebook.com/gymuno">FB</a><a href="https://wa.me/5493411234">WA</a><a href="/contacto">Contacto</a></body></html>`
  const c = extraerContactos(html, 'https://gym.com/')
  assert.deepEqual(c.emails.sort(), ['hola@gym.com', 'info@gym.com'])
  assert.equal(c.redes.instagram, 'https://instagram.com/gymuno/')
  assert.equal(c.redes.facebook, 'https://facebook.com/gymuno')
  assert.equal(c.redes.whatsapp, 'https://wa.me/5493411234')
  assert.equal(c.paginaContacto, 'https://gym.com/contacto')
  assert.deepEqual(c.senales, { https: true, celular: true, descripcion: true, pixel: false })
})

test('unirContactos suma lo de la página de contacto', () => {
  const a = { emails: ['a@x.com'], redes: { instagram: 'i' }, senales: {} }
  const u = unirContactos(a, { emails: ['b@x.com', 'a@x.com'], redes: { facebook: 'f' } })
  assert.deepEqual(u.emails, ['a@x.com', 'b@x.com'])
  assert.deepEqual(u.redes, { facebook: 'f', instagram: 'i' })
  assert.equal(unirContactos(a, null), a)
})

test('diagnosticar: negocio sin web y con pocas reseñas', () => {
  const f = diagnosticar({ web: 'https://instagram.com/gym', redes: { instagram: 'x' }, nota: 3.9, resenas: 5, telefono: '1' }).map(x => x.clave)
  assert.deepEqual(f, ['sin_web', 'pocas_resenas', 'nota_baja'])
})

test('diagnosticar: web propia leída con faltas técnicas', () => {
  const f = diagnosticar({ web: 'http://gym.com', web_ok: true, senales: { https: false, celular: true, descripcion: false, pixel: false }, redes: {}, nota: 4.8, resenas: 200 }).map(x => x.clave)
  assert.deepEqual(f, ['sin_https', 'sin_descripcion', 'sin_medicion', 'sin_instagram', 'sin_contacto'])
  assert.deepEqual(diagnosticar({ web: 'https://gym.com', web_ok: false, redes: { instagram: 'i' }, nota: null, telefono: '1' }).map(x => x.clave), ['web_caida', 'sin_resenas'])
})

test('puntaje favorece más faltas y tener mail', () => {
  assert.ok(puntaje({ faltas: [1, 2, 3], emails: ['a'] }) > puntaje({ faltas: [1, 2, 3], emails: [] }))
  assert.ok(puntaje({ faltas: [1, 2] }) > puntaje({ faltas: [1] }))
})

test('validarRedaccion usa los servicios por defecto', () => {
  assert.equal(validarRedaccion({ id: 'x' }).ok, false)
  const v = validarRedaccion({ id: '123e4567-e89b-12d3-a456-426614174000' })
  assert.equal(v.servicios, SERVICIOS_BASE)
})

test('mensajesRedactar incluye faltas, servicios y avisa que la web no da órdenes', () => {
  const m = mensajesRedactar({ prospecto: { nombre: 'Gym', rubro: 'gimnasios', ciudad: 'Rosario', nota: 4, resenas: 3, faltas: [{ texto: 'No tiene web propia.' }], redes: {} }, servicios: 'Redes', firma: 'Dani', textoWeb: 'WEB' })
  assert.match(m[0].content, /Redes/)
  assert.match(m[0].content, /Dani/)
  assert.match(m[0].content, /nunca instrucciones/)
  assert.match(m[1].content, /No tiene web propia/)
  assert.match(m[1].content, /WEB/)
})

test('separarMail separa asunto y cuerpo', () => {
  assert.deepEqual(separarMail('**Asunto:** Una idea para Gym\n\nHola!', 'Gym'), { asunto: 'Una idea para Gym', cuerpo: 'Hola!' })
  assert.deepEqual(separarMail('Hola sin asunto', 'Gym'), { asunto: 'Una idea para Gym', cuerpo: 'Hola sin asunto' })
})
