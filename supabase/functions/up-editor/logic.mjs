// Editor de UP: de un material (PDF, texto o link) propone piezas, chequea sus datos contra la base del proyecto y
// arma las variantes de cada pieza para cada red. Lógica pura; la red y la base quedan en index.ts.

import { largoX, MAX_X } from '../_shared/largoX.mjs'

export const PILARES = ['deportes', 'ia', 'automatizacion', 'proyectos']
export const MAX_PIEZAS = 12
export const LIMITES = { x_post: MAX_X, linkedin: 3000, caption: 2200, placas_min: 2, placas_max: 10, escenas_min: 3, escenas_max: 8 }

const texto = v => String(v ?? '').trim()
// El dato va en grande: solo el número o el nombre, sin la explicación entre paréntesis (esa va en dato_detalle).
export const datoCorto = v => texto(v).replace(/\s*\(.*\)\s*$/, '').trim()

// ---------- Datos de PDG ----------

// La Reserva guarda los clubes en mayúsculas y abreviados; PDG los muestra así.
export const NOMBRES_RESERVA = {
  'TALLERES CBA': 'Talleres', 'RIVER PLATE': 'River Plate', RACING: 'Racing Club', 'ROSARIO CENTRAL': 'Rosario Central',
  'BOCA JUNIORS': 'Boca Juniors', HURACAN: 'Huracán', BANFIELD: 'Banfield', 'VELEZ SARSFIELD': 'Vélez Sarsfield',
  PLATENSE: 'Platense', 'GIMNASIA LP': 'Gimnasia La Plata', 'BELGRANO CBA': 'Belgrano', UNION: 'Unión',
  'ESTUDIANTES LP': 'Estudiantes LP', "NEWELL'S": "Newell's Old Boys", INDEPENDIENTE: 'Independiente',
  'SAN LUIS FC': 'San Luis FC', 'SAN LORENZO': 'San Lorenzo', 'FERRO C.O.': 'Ferro Carril Oeste', SAT: 'SAT',
  'LANÚS': 'Lanús', 'UAI URQUIZA': 'UAI Urquiza',
}
const NOMBRES_PRIMERA = { 'Talleres de Córdoba': 'Talleres', 'San Luis': 'San Luis FC' }

const gol = v => (v === null || v === undefined || v === '' ? null : Number(v))

// Partidos de PDG a un formato común; los que no tienen resultado quedan sin goles.
export function normalizarPartidos(filas, torneo) {
  return (filas ?? []).map(f => {
    const reserva = torneo === 'reserva'
    const local = reserva ? (NOMBRES_RESERVA[f.equipo_local] ?? f.equipo_local) : (NOMBRES_PRIMERA[f.equipo_local_nombre] ?? f.equipo_local_nombre)
    const visitante = reserva ? (NOMBRES_RESERVA[f.equipo_visitante] ?? f.equipo_visitante) : (NOMBRES_PRIMERA[f.equipo_visitante_nombre] ?? f.equipo_visitante_nombre)
    return { local, visitante, gl: gol(f.goles_local), gv: gol(f.goles_visitante), fecha: Number(f.jornada) || null }
  })
}

const jugado = p => Number.isFinite(p.gl) && Number.isFinite(p.gv)

// Posiciones como las ordena PDG: puntos, diferencia de gol y goles a favor.
export function tablaDePosiciones(partidos) {
  const t = new Map()
  const fila = e => t.get(e) ?? t.set(e, { equipo: e, pts: 0, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0 }).get(e)
  for (const m of partidos.filter(jugado)) {
    for (const [eq, a, b] of [[m.local, m.gl, m.gv], [m.visitante, m.gv, m.gl]]) {
      const f = fila(eq)
      f.pj++; f.gf += a; f.gc += b
      if (a > b) { f.g++; f.pts += 3 } else if (a === b) { f.e++; f.pts++ } else f.p++
    }
  }
  return [...t.values()].sort((x, y) => y.pts - x.pts || (y.gf - y.gc) - (x.gf - x.gc) || y.gf - x.gf)
}

const coma = (n, d = 2) => n.toFixed(d).replace('.', ',')

export function resumenTorneo(nombre, partidos) {
  const j = partidos.filter(jugado)
  const goles = j.reduce((s, m) => s + m.gl + m.gv, 0)
  const porFecha = {}
  for (const m of j) porFecha[m.fecha] = (porFecha[m.fecha] ?? 0) + m.gl + m.gv
  const goleada = [...j].sort((a, b) => Math.abs(b.gl - b.gv) - Math.abs(a.gl - a.gv) || (b.gl + b.gv) - (a.gl + a.gv))[0]
  return {
    nombre, partidos: partidos.length, jugados: j.length, goles,
    promedio: j.length ? coma(goles / j.length) : '0',
    local: j.filter(m => m.gl > m.gv).length, empates: j.filter(m => m.gl === m.gv).length, visitante: j.filter(m => m.gl < m.gv).length,
    ceros: j.filter(m => m.gl === 0 && m.gv === 0).length,
    goleada: goleada ? `${goleada.local} ${goleada.gl}-${goleada.gv} ${goleada.visitante} (fecha ${goleada.fecha})` : null,
    porFecha, tabla: tablaDePosiciones(partidos),
  }
}

export function tablaAnual(...torneos) {
  const t = new Map()
  for (const tor of torneos) for (const f of tor.tabla) t.set(f.equipo, (t.get(f.equipo) ?? 0) + f.pts)
  return [...t.entries()].map(([equipo, pts]) => ({ equipo, pts })).sort((a, b) => b.pts - a.pts)
}

// El resumen oficial que publica PDG (partidos FIFA de la Selección femenina).
export function resumenSeleccion(json) {
  const r = json?.officialSummary
  if (!r?.matches) return null
  return { partidos: r.matches, g: r.wins, e: r.draws, p: r.losses, gf: r.gf, gc: r.ga, corte: json.sourceSnapshot ?? null }
}

// El contexto que leen el chequeo y el redactor: solo números que salen de la base, con la fecha de consulta.
export function contextoPDG({ apertura, clausura, reserva, goleadoras, seleccion }, consultado) {
  const lineas = [`DATOS DE LA BASE DE POINT DATA GLOBAL (consultados el ${consultado}). Son los únicos números verificados.`]
  for (const t of [apertura, clausura, reserva].filter(Boolean)) {
    lineas.push(`\n${t.nombre}: ${t.jugados} de ${t.partidos} partidos con resultado, ${t.goles} goles, ${t.promedio} por partido. Gana el local ${t.local}, empates ${t.empates}, gana el visitante ${t.visitante}, ${t.ceros} partidos 0 a 0. Mayor goleada: ${t.goleada}.`)
    lineas.push(`Goles por fecha: ${Object.entries(t.porFecha).map(([f, n]) => `F${f} ${n}`).join(', ')}.`)
    lineas.push('Posiciones (equipo: pts, PJ, G-E-P, GF-GC): ' + t.tabla.map((f, i) => `${i + 1}. ${f.equipo}: ${f.pts} pts, ${f.pj} PJ, ${f.g}-${f.e}-${f.p}, ${f.gf}-${f.gc}`).join('; ') + '.')
  }
  if (apertura && clausura) lineas.push('\nTabla anual (Apertura + Clausura): ' + tablaAnual(apertura, clausura).map((f, i) => `${i + 1}. ${f.equipo} ${f.pts}`).join('; ') + '.')
  if (goleadoras?.length) lineas.push('\nGoleadoras del Clausura (TyC Sports): ' + goleadoras.map(g => `${g.jugadora} (${g.equipo}) ${g.goles}`).join('; ') + '.')
  if (seleccion?.partidos) lineas.push(`\nSelección Argentina femenina, partidos oficiales FIFA: ${seleccion.partidos} (${seleccion.g} victorias, ${seleccion.e} empates, ${seleccion.p} derrotas), ${seleccion.gf} goles a favor y ${seleccion.gc} en contra.${seleccion.corte ? ` Datos al ${seleccion.corte}.` : ''}`)
  return lineas.join('\n')
}

// La configuración pública de la web de PDG (la misma que usa el navegador): URL y clave anónima de su base.
export function leerConfigPDG(js) {
  const url = String(js ?? '').match(/SUPA_URL\s*=\s*['"]([^'"]+)['"]/)?.[1]
  const clave = String(js ?? '').match(/SUPA_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1]
  return url && clave ? { url, clave } : null
}

// ---------- Prompts y lectura de lo que devuelve la IA ----------

const VOZ = `Escribís para las redes de Daniela Portela Chain, que cuenta lo que construye con IA y automatización (sus proyectos, deportes y datos). Español rioplatense (vos), claro, directo, sin jerga, sin emojis, sin hashtags salvo que se pidan.
Regla central: NO INVENTES DATOS. Cada número, nombre o resultado tiene que salir del material o de los datos verificados que se te pasan. Si no lo tenés, no lo pongas.`

export function promptEditor({ titulo, proyecto, excluir = [] }) {
  return {
    sistema: `${VOZ}
Sos el editor de UP. Leés un material entero (un ebook, un documento o una página) y proponés piezas de contenido para redes.
Cada pieza es UNA idea con UN dato fuerte que se puede contar en un hilo, un video corto, un carrusel, un post de LinkedIn y un artículo web.
Pilares posibles: deportes, ia, automatizacion, proyectos. Mirá todo desde la IA y la automatización cuando el material lo permita.
Devolvé SOLO JSON: {"piezas":[{"titulo":"…","pilar":"deportes|ia|automatizacion|proyectos","fuente":"de qué parte del material sale (capítulo, página o sección)","dato":"solo el número o el dato corto, sin explicación","dato_detalle":"qué es ese número, en pocas palabras","resumen":"2 o 3 oraciones con lo que cuenta la pieza, con los datos tal como están en el material"}]}
Entre 6 y ${MAX_PIEZAS} piezas, distintas entre sí. Títulos cortos (hasta 60 caracteres).`,
    usuario: `MATERIAL: ${titulo}${proyecto ? `\nPROYECTO: ${proyecto}` : ''}${excluir.length ? `\nYA PROPUESTAS (no las repitas, buscá otras): ${excluir.join(' · ')}` : ''}\nProponé las piezas.`,
  }
}

export function leerPropuestas(salida) {
  const lista = Array.isArray(salida?.piezas) ? salida.piezas : []
  return lista.map(p => ({
    titulo: texto(p?.titulo).slice(0, 120),
    pilar: PILARES.includes(texto(p?.pilar).toLowerCase()) ? texto(p.pilar).toLowerCase() : 'proyectos',
    fuente: texto(p?.fuente) || null,
    dato: datoCorto(p?.dato) || null,
    dato_detalle: texto(p?.dato_detalle) || null,
    resumen: texto(p?.resumen) || null,
  })).filter(p => p.titulo).slice(0, MAX_PIEZAS)
}

export function promptChequeo(piezas, contexto) {
  return {
    sistema: `Sos el investigador de UP. Chequeás los datos de cada pieza contra los datos verificados de la base del proyecto.
Si el dato está en los datos verificados, devolvelo actualizado (el material puede ser viejo: manda la base) y decí de dónde sale.
Si la base no tiene ese dato, devolvé "chequeo": null y dejá el dato como está. Nunca inventes.
Devolvé SOLO JSON: {"piezas":[{"i":0,"dato":"…","dato_detalle":"…","resumen":"el resumen corregido con los datos de la base","chequeo":"qué parte de la base lo confirma (por ejemplo: Base de PDG · Clausura 2026, 120 de 120 partidos) o null"}]}`,
    usuario: `${contexto}\n\nPIEZAS:\n${piezas.map((p, i) => `${i}. ${p.titulo} · dato: ${p.dato ?? '—'} (${p.dato_detalle ?? ''}) · ${p.resumen ?? ''}`).join('\n')}`,
  }
}

export function aplicarChequeo(piezas, salida) {
  const porI = new Map((Array.isArray(salida?.piezas) ? salida.piezas : []).map(c => [Number(c?.i), c]))
  return piezas.map((p, i) => {
    const c = porI.get(i)
    if (!c || !texto(c.chequeo)) return { ...p, chequeo: null }
    return { ...p, dato: datoCorto(c.dato) || p.dato, dato_detalle: texto(c.dato_detalle) || p.dato_detalle, resumen: texto(c.resumen) || p.resumen, chequeo: texto(c.chequeo) }
  })
}

export function promptVariantes(pieza, { material, contexto, extra } = {}) {
  const datos = `PIEZA: ${pieza.titulo}\nPILAR: ${pieza.pilar}\nDATO: ${pieza.dato ?? '—'} (${pieza.dato_detalle ?? ''})\nQUÉ CUENTA: ${pieza.resumen ?? ''}\nSALE DE: ${material}${pieza.fuente ? `, ${pieza.fuente}` : ''}${contexto ? `\n\n${contexto}` : ''}`
  if (extra) {
    return {
      sistema: `${VOZ}\nSos el redactor de UP. Escribí la versión de esta pieza para: ${extra}. Devolvé SOLO JSON: {"formato":"cómo es esa versión, en pocas palabras","texto":"el texto completo"}`,
      usuario: datos,
    }
  }
  return {
    sistema: `${VOZ}
Sos el redactor de UP. De una pieza escribís sus variantes, una por red, contando el mismo dato a la manera de cada una:
- x: hilo de 3 posts de hasta ${LIMITES.x_post} caracteres cada uno, con el dato duro.
- video: guion de un video vertical de 20 a 30 segundos sin cámara (sirve para Reel, TikTok y Shorts): entre ${LIMITES.escenas_min} y ${LIMITES.escenas_max} escenas con el texto corto que aparece en pantalla (la primera es el gancho) y qué se ve de fondo (una captura del proyecto o un fondo liso; nunca a Daniela). Más el caption.
- instagram: carrusel de 5 a 7 placas (título corto y texto breve cada una) y el caption, de hasta ${LIMITES.caption} caracteres.
- linkedin: el detrás de escena (cómo se hizo, qué se automatizó, qué se aprendió), hasta ${LIMITES.linkedin} caracteres.
- web: artículo para su web: título, bajada de una oración y cuerpo de 3 a 5 párrafos.
Devolvé SOLO JSON: {"x":{"posts":["…","…","…"]},"video":{"escenas":[{"texto":"…","fondo":"…"}],"caption":"…"},"instagram":{"placas":[{"titulo":"…","texto":"…"}],"caption":"…"},"linkedin":{"texto":"…"},"web":{"titulo":"…","bajada":"…","cuerpo":"…"}}`,
    usuario: datos,
  }
}

// Mismo formato de texto que escribe el pipeline de UP, así el Diseñador y la pantalla Publicación lo leen igual.
export function armarVariantes(salida) {
  const out = []
  const posts = (Array.isArray(salida?.x?.posts) ? salida.x.posts : []).map(texto).filter(Boolean)
  if (posts.length) out.push({ red: 'x', texto: posts.length === 1 ? posts[0] : posts.map((p, i) => `${i + 1}/ ${p}`).join('\n\n'), contenido: { formato: 'x', posts } })
  const escenas = (Array.isArray(salida?.video?.escenas) ? salida.video.escenas : []).map(e => ({ texto: texto(e?.texto), fondo: texto(e?.fondo) })).filter(e => e.texto)
  if (escenas.length) {
    const caption = texto(salida.video.caption)
    out.push({ red: 'video', texto: escenas.map((e, i) => `Escena ${i + 1}. ${e.texto}${e.fondo ? `\n(Fondo: ${e.fondo})` : ''}`).join('\n\n') + (caption ? `\n\nCaption:\n${caption}` : ''), contenido: { formato: 'reel', escenas, caption } })
  }
  const placas = (Array.isArray(salida?.instagram?.placas) ? salida.instagram.placas : []).map(p => ({ titulo: texto(p?.titulo), texto: texto(p?.texto) })).filter(p => p.titulo || p.texto)
  if (placas.length) {
    const caption = texto(salida.instagram.caption)
    out.push({ red: 'instagram', texto: placas.map((p, i) => `Placa ${i + 1}. ${p.titulo}\n${p.texto}`).join('\n\n') + (caption ? `\n\nCaption:\n${caption}` : ''), contenido: { formato: 'carrusel', placas, caption } })
  }
  const li = texto(salida?.linkedin?.texto)
  if (li) out.push({ red: 'linkedin', texto: li, contenido: { formato: 'linkedin' } })
  const w = salida?.web ?? {}
  if (texto(w.titulo) || texto(w.cuerpo)) out.push({ red: 'web', texto: [texto(w.titulo), texto(w.bajada), texto(w.cuerpo)].filter(Boolean).join('\n\n'), contenido: { formato: 'web', titulo: texto(w.titulo), bajada: texto(w.bajada) } })
  return out
}

// Lo que se pasa de largo para cada red.
export function largosExcedidos(v) {
  const c = v.contenido ?? {}
  if (v.red === 'x') return (c.posts ?? []).map((p, i) => (largoX(p) > LIMITES.x_post ? `El post ${i + 1} tiene ${largoX(p)} caracteres; X admite ${LIMITES.x_post}.` : null)).filter(Boolean)
  if (v.red === 'linkedin' && v.texto.length > LIMITES.linkedin) return [`Tiene ${v.texto.length} caracteres; LinkedIn admite ${LIMITES.linkedin}.`]
  if ((v.red === 'instagram' || v.red === 'video') && (c.caption ?? '').length > LIMITES.caption) return [`El caption tiene ${c.caption.length} caracteres; Instagram admite ${LIMITES.caption}.`]
  return []
}

// Números que aparecen en el texto y no están en ninguna fuente: el revisor los marca para que Daniela los mire.
const cifras = t => String(t ?? '').match(/\d+(?:[.,]\d+)*/g) ?? []
const digitos = c => c.replace(/[.,]/g, '')
export function numerosSinFuente(textoVariante, fuentes = []) {
  const conocidas = new Set(fuentes.flatMap(f => cifras(f).map(digitos)))
  const limpio = String(textoVariante).replace(/^\d+\/\s/gm, '').replace(/^(Placa|Escena)\s+\d+\./gm, '')
  return [...new Set(cifras(limpio).filter(c => !conocidas.has(digitos(c))))]
}

export function alertasDe(v, fuentes) {
  const sin = numerosSinFuente(v.texto, fuentes)
  return [...largosExcedidos(v), ...(sin.length ? [`Revisá estos números, no están en el material ni en la base: ${sin.join(', ')}.`] : [])]
}

// ---------- Links ----------

export function urlPermitida(valor) {
  try {
    const u = new URL(String(valor).trim())
    if (!/^https?:$/.test(u.protocol)) return null
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[?::1)/.test(u.hostname)) return null
    return u.toString()
  } catch { return null }
}

export function htmlATexto(html) {
  return String(html ?? '')
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()
    .slice(0, 200000)
}

export function parsearJson(t) {
  const limpio = String(t ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try { return JSON.parse(limpio) } catch { /* puede venir con texto antes o después */ }
  const i = limpio.indexOf('{'), j = limpio.lastIndexOf('}')
  if (i !== -1 && j > i) { try { return JSON.parse(limpio.slice(i, j + 1)) } catch { /* sigue abajo */ } }
  throw new Error('La IA no devolvió una respuesta que se pueda leer.')
}
