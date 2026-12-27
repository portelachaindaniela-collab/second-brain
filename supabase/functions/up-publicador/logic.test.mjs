import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hoyAR, horaAR, tocaPublicar, elegirParaPublicar, vencida, escaparLinkedIn, cuerpoPostLinkedIn, urlPostLinkedIn, motivoErrorLinkedIn } from './logic.mjs'

test('día y hora de Buenos Aires', () => {
  assert.equal(hoyAR(new Date('2026-10-07T02:30:00Z')), '2026-10-06')
  assert.equal(horaAR(new Date('2026-10-06T12:05:00Z')), '09:05')
  assert.equal(horaAR(new Date('2026-10-06T02:30:00Z')), '23:30')
})

test('publica lo aprobado de hoy (o vencido hace pocos días), en una red automática y cuando llegó la hora', () => {
  const p = { estado: 'aprobado', red: 'linkedin', fecha: '2026-10-06' }
  assert.equal(tocaPublicar(p, '09:00:00', '2026-10-06', '09:00'), true)
  assert.equal(tocaPublicar(p, '09:00:00', '2026-10-06', '08:59'), false)
  assert.equal(tocaPublicar(p, null, '2026-10-06', '23:00'), false)
  assert.equal(tocaPublicar({ ...p, estado: 'pendiente' }, '09:00', '2026-10-06', '10:00'), false)
  assert.equal(tocaPublicar({ ...p, fecha: '2026-10-05' }, '09:00', '2026-10-06', '10:00'), true, 'lo de ayer aprobado tarde sale en el próximo horario')
  assert.equal(tocaPublicar({ ...p, fecha: '2026-09-28' }, '09:00', '2026-10-06', '10:00'), false, 'más de 7 días ya no sale solo')
  assert.equal(tocaPublicar({ ...p, fecha: '2026-10-07' }, '09:00', '2026-10-06', '10:00'), false, 'lo de mañana espera a mañana')
  assert.equal(tocaPublicar({ ...p, red: 'x' }, '09:00', '2026-10-06', '10:00'), false)
  assert.equal(tocaPublicar({ ...p, error_publicacion: 'LinkedIn respondió 500.' }, '09:00', '2026-10-06', '10:00'), false)
})

test('lo vencido sale de a uno y solo si ese día no sale nada más en esa red', () => {
  const hoy = '2026-10-10'
  const de = fecha => ({ id: fecha, fecha, estado: 'aprobado', red: 'linkedin' })
  assert.equal(vencida(de('2026-10-03'), hoy), true)
  assert.equal(vencida(de('2026-10-02'), hoy), false)
  assert.equal(vencida(de(hoy), hoy), false)
  assert.deepEqual(elegirParaPublicar([de('2026-10-08'), de(hoy), de('2026-10-05')], hoy).map(p => p.id), [hoy], 'la de hoy tiene prioridad')
  assert.deepEqual(elegirParaPublicar([de('2026-10-08'), de('2026-10-05')], hoy).map(p => p.id), ['2026-10-05'], 'la más vieja primero, una sola')
  assert.deepEqual(elegirParaPublicar([de('2026-10-08')], hoy, 1), [], 'si hoy ya salió algo, espera a mañana')
  assert.deepEqual(elegirParaPublicar([de(hoy)], hoy, 1).map(p => p.id), [hoy], 'lo de hoy sale igual, como siempre')
})

test('escapa los caracteres reservados de LinkedIn', () => {
  assert.equal(escaparLinkedIn('Equipo de 7 (Colegiales) #futsal @club_x ~ *hola* [a] {b} <c> | \\'), 'Equipo de 7 \\(Colegiales\\) \\#futsal \\@club\\_x \\~ \\*hola\\* \\[a\\] \\{b\\} \\<c\\> \\| \\\\')
  assert.equal(escaparLinkedIn('Sin nada raro: 4.300, +170%.'), 'Sin nada raro: 4.300, +170%.')
})

test('arma el post para el perfil de la dueña', () => {
  const c = cuerpoPostLinkedIn('abc123', 'Hola (prueba)')
  assert.equal(c.author, 'urn:li:person:abc123')
  assert.equal(c.commentary, 'Hola \\(prueba\\)')
  assert.equal(c.visibility, 'PUBLIC')
  assert.equal(c.lifecycleState, 'PUBLISHED')
})

test('link al post y mensajes de error', () => {
  assert.equal(urlPostLinkedIn('urn:li:share:123'), 'https://www.linkedin.com/feed/update/urn:li:share:123/')
  assert.equal(urlPostLinkedIn(null), null)
  assert.match(motivoErrorLinkedIn(401, {}), /Reconectala/)
  assert.match(motivoErrorLinkedIn(500, { message: 'boom' }), /500: boom/)
})

test('arma el post con documento o imágenes', async () => {
  const { cuerpoPostLinkedIn, planDeAdjuntos } = await import('./logic.mjs')
  assert.equal(cuerpoPostLinkedIn('p1', 'hola').content, undefined)
  assert.deepEqual(cuerpoPostLinkedIn('p1', 'hola', { documento: { urn: 'urn:li:document:1', titulo: 'Propuesta' } }).content, { media: { title: 'Propuesta', id: 'urn:li:document:1' } })
  assert.deepEqual(cuerpoPostLinkedIn('p1', 'hola', { imagenes: ['urn:li:image:1'] }).content, { media: { id: 'urn:li:image:1' } })
  assert.deepEqual(cuerpoPostLinkedIn('p1', 'hola', { imagenes: ['a', 'b'] }).content, { multiImage: { images: [{ id: 'a' }, { id: 'b' }] } })
  assert.equal(planDeAdjuntos([{ tipo: 'documento', nombre: 'Propuesta Olé.pdf' }]).documento.titulo, 'Propuesta Olé')
  assert.equal(planDeAdjuntos([{ tipo: 'imagen' }, { tipo: 'imagen' }]).imagenes.length, 2)
  assert.match(planDeAdjuntos([{ tipo: 'documento', nombre: 'a.pdf' }, { tipo: 'imagen' }]).error, /uno u otro/)
  assert.deepEqual(planDeAdjuntos([]), { imagenes: [] })
})
