import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizarPartidos, tablaDePosiciones, resumenTorneo, tablaAnual, resumenSeleccion, contextoPDG, leerConfigPDG,
  leerPropuestas, aplicarChequeo, datoCorto, armarVariantes, largosExcedidos, numerosSinFuente, alertasDe, urlPermitida, htmlATexto, parsearJson,
} from './logic.mjs'

const primera = [
  { equipo_local_nombre: 'Boca Juniors', equipo_visitante_nombre: 'Talleres de Córdoba', goles_local: 3, goles_visitante: 0, jornada: 1 },
  { equipo_local_nombre: 'San Luis', equipo_visitante_nombre: 'Boca Juniors', goles_local: 1, goles_visitante: 1, jornada: 2 },
  { equipo_local_nombre: 'Talleres de Córdoba', equipo_visitante_nombre: 'San Luis', goles_local: null, goles_visitante: null, jornada: 3 },
]

test('normaliza nombres y deja sin goles los partidos sin jugar', () => {
  const p = normalizarPartidos(primera, 'apertura')
  assert.equal(p[0].visitante, 'Talleres')
  assert.equal(p[1].local, 'San Luis FC')
  assert.equal(p[2].gl, null)
  const r = normalizarPartidos([{ equipo_local: 'TALLERES CBA', equipo_visitante: 'RIVER PLATE', goles_local: '2', goles_visitante: '0', jornada: '4' }], 'reserva')
  assert.deepEqual(r[0], { local: 'Talleres', visitante: 'River Plate', gl: 2, gv: 0, fecha: 4 })
})

test('tabla: puntos, diferencia y goles a favor', () => {
  const t = tablaDePosiciones(normalizarPartidos(primera, 'apertura'))
  assert.deepEqual(t.map(f => [f.equipo, f.pts, f.pj]), [['Boca Juniors', 4, 2], ['San Luis FC', 1, 1], ['Talleres', 0, 1]])
})

test('resumen del torneo cuenta solo los jugados', () => {
  const r = resumenTorneo('Apertura 2026', normalizarPartidos(primera, 'apertura'))
  assert.equal(r.partidos, 3)
  assert.equal(r.jugados, 2)
  assert.equal(r.goles, 5)
  assert.equal(r.promedio, '2,50')
  assert.equal(r.local, 1)
  assert.equal(r.empates, 1)
  assert.match(r.goleada, /Boca Juniors 3-0 Talleres/)
  assert.deepEqual(tablaAnual(r, r)[0], { equipo: 'Boca Juniors', pts: 8 })
})

test('Selección: usa el resumen oficial que publica PDG', () => {
  assert.equal(resumenSeleccion({}), null)
  assert.deepEqual(resumenSeleccion({ sourceSnapshot: '2026-10-10', officialSummary: { matches: 222, wins: 93, draws: 41, losses: 88, gf: 370, ga: 364 } }),
    { partidos: 222, g: 93, e: 41, p: 88, gf: 370, gc: 364, corte: '2026-10-10' })
})

test('contexto de PDG trae los números y la fecha de consulta', () => {
  const t = resumenTorneo('Clausura 2026', normalizarPartidos(primera, 'apertura'))
  const c = contextoPDG({ clausura: t, goleadoras: [{ jugadora: 'Luciana Zacmon', equipo: 'San Lorenzo', goles: 15 }], seleccion: { partidos: 222, g: 93, e: 41, p: 88, gf: 370, gc: 364 } }, '27/12/2026')
  assert.match(c, /27\/12\/2026/)
  assert.match(c, /Clausura 2026: 2 de 3 partidos/)
  assert.match(c, /Luciana Zacmon \(San Lorenzo\) 15/)
  assert.match(c, /222 \(93 victorias/)
})

test('lee la configuración pública de PDG', () => {
  assert.deepEqual(leerConfigPDG("const SUPA_URL='https://x.supabase.co';\nconst SUPA_KEY='abc';"), { url: 'https://x.supabase.co', clave: 'abc' })
  assert.equal(leerConfigPDG('nada'), null)
})

test('propuestas: pilar desconocido pasa a proyectos y se descartan sin título', () => {
  const p = leerPropuestas({ piezas: [{ titulo: 'Clausura', pilar: 'Deportes', dato: '33' }, { titulo: 'X', pilar: 'otra' }, { pilar: 'ia' }] })
  assert.equal(p.length, 2)
  assert.equal(p[0].pilar, 'deportes')
  assert.equal(p[1].pilar, 'proyectos')
  assert.deepEqual(leerPropuestas(null), [])
})

test('chequeo: actualiza el dato si la base lo confirma; si no, queda sin chequear', () => {
  const piezas = [{ titulo: 'A', dato: '30', resumen: 'viejo' }, { titulo: 'B', dato: '4' }]
  const r = aplicarChequeo(piezas, { piezas: [{ i: 0, dato: '33', chequeo: 'Base de PDG · Clausura' }, { i: 1, chequeo: null }] })
  assert.equal(r[0].dato, '33')
  assert.equal(r[0].resumen, 'viejo')
  assert.equal(r[0].chequeo, 'Base de PDG · Clausura')
  assert.equal(r[1].chequeo, null)
  assert.equal(r[1].dato, '4')
})

test('variantes con el mismo formato de texto que el pipeline', () => {
  const v = armarVariantes({
    x: { posts: ['Uno', 'Dos'] },
    video: { escenas: [{ texto: 'Gancho', fondo: 'tabla' }], caption: 'Cap' },
    instagram: { placas: [{ titulo: 'T', texto: 'x' }], caption: 'C' },
    linkedin: { texto: 'Detrás de escena' },
    web: { titulo: 'Título', bajada: 'Bajada', cuerpo: 'Cuerpo' },
  })
  assert.deepEqual(v.map(x => x.red), ['x', 'video', 'instagram', 'linkedin', 'web'])
  assert.equal(v[0].texto, '1/ Uno\n\n2/ Dos')
  assert.equal(v[1].texto, 'Escena 1. Gancho\n(Fondo: tabla)\n\nCaption:\nCap')
  assert.equal(v[1].contenido.formato, 'reel')
  assert.equal(v[2].texto, 'Placa 1. T\nx\n\nCaption:\nC')
  assert.equal(v[4].texto, 'Título\n\nBajada\n\nCuerpo')
  assert.deepEqual(armarVariantes({}), [])
})

test('alertas: largos y números que no salen de ninguna fuente', () => {
  assert.equal(largosExcedidos({ red: 'x', texto: '', contenido: { posts: ['a'.repeat(281)] } }).length, 1)
  assert.deepEqual(numerosSinFuente('1/ Boca sumó 33 puntos y 12 goles', ['33 puntos']), ['12'])
  assert.deepEqual(numerosSinFuente('Placa 2. 1.660 goles', ['1660']), [])
  assert.deepEqual(alertasDe({ red: 'linkedin', texto: 'Son 33', contenido: {} }, ['33']), [])
})

test('links: solo http(s) públicos', () => {
  assert.equal(urlPermitida('ftp://a.com'), null)
  assert.equal(urlPermitida('http://localhost:3000'), null)
  assert.equal(urlPermitida('https://pointdataglobal.netlify.app'), 'https://pointdataglobal.netlify.app/')
  assert.equal(htmlATexto('<p>Hola</p><script>x</script><p>chau &amp; listo</p>'), 'Hola\n chau & listo')
  assert.deepEqual(parsearJson('```json\n{"a":1}\n```'), { a: 1 })
  assert.throws(() => parsearJson('no'))
})

test('el dato va sin la explicación entre paréntesis', () => {
  assert.equal(datoCorto('38 (puntos sumados por Racing Club)'), '38')
  assert.equal(datoCorto('14 de 17'), '14 de 17')
  assert.equal(leerPropuestas({ piezas: [{ titulo: 'A', dato: '3,33 (promedio)' }] })[0].dato, '3,33')
})

test('JSON con texto alrededor se lee igual', () => {
  assert.deepEqual(parsearJson('Acá va:\n{"a":{"b":1}}\nListo.'), { a: { b: 1 } })
  assert.throws(() => parsearJson('{"a": "cortado'))
})
