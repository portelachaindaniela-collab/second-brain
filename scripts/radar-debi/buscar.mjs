// BOOCA · la parte que busca. Corre en la GitHub Action radar-debi porque a los servidores de Supabase los portales
// no les responden. Busca en LinkedIn, Bumeran, ZonaJobs y Computrabajo, descarta por título, abre lo que queda y se
// lo manda a la función trabajador-radar-debi, que decide con la IA y escribe la planilla.
//
// En la Action se identifica con el token OIDC de GitHub. A mano: node buscar.mjs --archivo salida.json [--conocidas c.json]
// guarda lo encontrado en un archivo en vez de mandarlo.
import { writeFileSync, readFileSync } from 'node:fs'
import {
  TERMINOS, DIAS_VIGENCIA, SITIOS_NAVENT, claveOferta, urlListaLinkedin, urlDetalleLinkedin, leerListaLinkedin,
  leerDetalleLinkedin, cuerpoBusquedaNavent, ofertaNavent, textoFichaNavent, urlListaComputrabajo, leerListaComputrabajo,
  leerDetalleComputrabajo, descartePorTitulo, OIDC, MAX_OFERTAS_RECIBIDAS,
} from '../../supabase/functions/trabajador-radar-debi/logic.mjs'

const FUNCION = 'https://itultpcdafpxpgtblgfb.supabase.co/functions/v1/trabajador-radar-debi'
const APIKEY = 'sb_publishable_jK_ebdVy29E9sKQA4sd3Qw_X4YJJ4Qu' // clave pública (la misma que usa la app)
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const MAX_ABRIR = 120
const dormir = ms => new Promise(r => setTimeout(r, ms))
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())
const limite = new Date(Date.now() - DIAS_VIGENCIA * 86_400_000).toISOString().slice(0, 10)
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null }

const log = []
const anotar = m => { log.push(m); console.log(m) }
const pedir = (url, init = {}) => fetch(url, {
  ...init, headers: { 'User-Agent': NAVEGADOR, 'Accept-Language': 'es-AR,es;q=0.9', ...init.headers }, signal: AbortSignal.timeout(20000),
}).catch(e => ({ ok: false, status: 0, error: e }))

async function tokenGitHub() {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: t } = process.env
  if (!url || !t) return null
  const r = await fetch(`${url}&audience=${OIDC.audiencia}`, { headers: { Authorization: `bearer ${t}` } })
  return (await r.json()).value
}

async function funcion(token, body) {
  const r = await fetch(FUNCION, {
    method: 'POST', headers: { apikey: APIKEY, 'x-github-oidc': token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(170000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`BOOCA respondió ${r.status}: ${j.error ?? 'sin detalle'}`)
  return j
}

// ── Buscar ──
const linkedin = { frenado: false }
async function buscarLinkedin() {
  const ofertas = []
  for (const t of TERMINOS) {
    const r = await pedir(urlListaLinkedin(t))
    if (r.status === 429 || r.status === 999) { linkedin.frenado = true; anotar(`LinkedIn frenó en «${t}» (HTTP ${r.status}).`); break }
    if (r.ok) ofertas.push(...leerListaLinkedin(await r.text()))
    await dormir(1500 + Math.random() * 1000)
  }
  return ofertas
}

async function buscarNavent(portal) {
  const s = SITIOS_NAVENT[portal]
  const ofertas = []
  for (const t of TERMINOS) {
    const r = await pedir(`${s.host}/api/avisos/searchV2?pageSize=50&page=0&sort=RECIENTES`, {
      method: 'POST',
      headers: { 'x-site-id': s.id, 'x-pre-session-token': crypto.randomUUID(), 'Content-Type': 'application/json', Origin: s.host, Referer: `${s.host}/empleos.html` },
      body: JSON.stringify(cuerpoBusquedaNavent(t)),
    })
    if (!r.ok) { anotar(`${portal} «${t}»: HTTP ${r.status}`); continue }
    ofertas.push(...((await r.json())?.content ?? []).map(c => ofertaNavent(c, portal)))
    await dormir(400)
  }
  return ofertas
}

async function buscarComputrabajo() {
  const ofertas = []
  for (const t of TERMINOS) {
    const r = await pedir(urlListaComputrabajo(t), { headers: { Referer: 'https://ar.computrabajo.com/' } })
    if (r.status === 404) continue
    if (!r.ok) { anotar(`Computrabajo «${t}»: HTTP ${r.status}`); if (r.status === 403) break; continue }
    ofertas.push(...leerListaComputrabajo(await r.text(), hoy))
    await dormir(1500)
  }
  return ofertas
}

// ── Abrir (null = no se pudo ahora; queda para la próxima vuelta) ──
async function abrir(o) {
  if (o.portal === 'Linkedin') {
    if (linkedin.frenado) return null
    await dormir(3000 + Math.random() * 3000)
    const r = await pedir(urlDetalleLinkedin(o.id))
    if (r.status === 429 || r.status === 999) { linkedin.frenado = true; anotar('LinkedIn frenó al abrir avisos.'); return null }
    return r.ok ? leerDetalleLinkedin(await r.text()) : null
  }
  if (o.portal === 'Computrabajo') {
    await dormir(1200)
    const r = await pedir(o.link, { headers: { Referer: 'https://ar.computrabajo.com/' } })
    return r.ok ? leerDetalleComputrabajo(await r.text()) : null
  }
  for (const s of [SITIOS_NAVENT[o.portal], ...Object.values(SITIOS_NAVENT)]) {
    const r = await pedir(`${s.host}/api/candidates/fichaAvisoNormalizada/${o.id}`, { headers: { 'x-site-id': s.id } })
    if (r.ok) { const f = textoFichaNavent(await r.json().catch(() => null)); if (f) return f }
  }
  return o.descripcion ? { descripcion: o.descripcion, cerrada: false } : null
}

// ── Corrida ──
const archivo = arg('--archivo')
const token = archivo ? null : await tokenGitHub()
if (!archivo && !token) { console.error('Sin token de GitHub: corré con --archivo salida.json para probar a mano.'); process.exit(1) }
const conocidas = new Set(arg('--conocidas') ? JSON.parse(readFileSync(arg('--conocidas'), 'utf8')) : token ? (await funcion(token, { accion: 'conocidas' })).claves : [])
anotar(`Ya conocidas: ${conocidas.size}.`)

const [deLinkedin, deBumeran, deZonaJobs, deComputrabajo] = await Promise.all([buscarLinkedin(), buscarNavent('Bumeran'), buscarNavent('ZonaJobs'), buscarComputrabajo()])
anotar(`Encontradas: LinkedIn ${deLinkedin.length}, Bumeran ${deBumeran.length}, ZonaJobs ${deZonaJobs.length}, Computrabajo ${deComputrabajo.length}.`)

const candidatas = new Map()
let porTitulo = 0
for (const o of [...deLinkedin, ...deBumeran, ...deZonaJobs, ...deComputrabajo]) {
  const clave = claveOferta(o.link)
  if (conocidas.has(clave) || candidatas.has(clave) || (o.fecha && o.fecha < limite)) continue
  if (descartePorTitulo(o.titulo)) { porTitulo++; continue }
  candidatas.set(clave, o)
}
anotar(`Nuevas para revisar: ${candidatas.size} (otras ${porTitulo} no son de sus búsquedas por el título).`)

const abiertas = []
let sinAbrir = 0
for (const o of [...candidatas.values()].slice(0, Math.min(MAX_ABRIR, MAX_OFERTAS_RECIBIDAS))) {
  const d = await abrir(o)
  if (!d) { sinAbrir++; continue }
  abiertas.push({ portal: o.portal, id: o.id, link: o.link, titulo: o.titulo, empresa: o.empresa, lugar: o.lugar, fecha: o.fecha, descripcion: d.descripcion, cerrada: d.cerrada })
}
anotar(`Abiertas: ${abiertas.length}. Sin poder abrir (quedan para la próxima): ${sinAbrir + Math.max(0, candidatas.size - MAX_ABRIR)}.`)

if (archivo) {
  writeFileSync(archivo, JSON.stringify({ ofertas: abiertas }))
  anotar(`Guardado en ${archivo}.`)
} else if (abiertas.length) {
  const r = await funcion(await tokenGitHub(), { ofertas: abiertas })
  anotar(`BOOCA: ${r.estado}. Entraron a la planilla ${r.nuevas?.length ?? 0}: ${(r.nuevas ?? []).join(' | ') || 'ninguna'}. Descartadas ${r.descartadas ?? 0}, pendientes ${r.pendientes ?? 0}.`)
  if (r.estado !== 'ok') process.exitCode = 1
} else {
  anotar('No hay nada nuevo para mandarle a BOOCA.')
}
