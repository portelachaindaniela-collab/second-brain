// BOOCA, el radar laboral de Debi: busca ofertas en LinkedIn, Bumeran, ZonaJobs y Computrabajo, descarta las que no le sirven y escribe las
// que van en la pestaña oculta "Datos LinkedIn" de su planilla (la pestaña "Ofertas" las muestra sola con una
// fórmula). Después le manda un mail con las novedades y el link. Acá va todo lo que no llama a la red ni a la base.
import { armarProveedores } from '../_shared/ia.mjs'

export const TRABAJADOR = 'radar_debi'
export const PESTANA = 'Datos LinkedIn'
export const DIAS_VIGENCIA = 30
export const AREAS = ['Fraude y compliance', 'Seguros', 'Legal']

export const TERMINOS = [
  'prevención de fraude', 'fraud analyst', 'fraude', 'AML', 'KYC', 'PLA', 'lavado de dinero', 'compliance',
  'riesgo operacional', 'siniestros', 'analista de siniestros', 'fraude seguros', 'estudiante de abogacía',
  'paralegal', 'asistente legal', 'pasante legal',
]

export const proveedores = env => armarProveedores(env, 'trabajador-radar-debi', { groq: 'openai/gpt-oss-120b', gemini: env.BS67_MODEL || 'gemini-3.6-flash' })

export const normal = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
export function decodificar(s) {
  return String(s ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+|#39);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)
}

// HTML → texto con un renglón por párrafo o viñeta.
export function textoPlano(html) {
  return decodificar(String(html ?? '')
    .replace(/<\s*(br|\/p|\/li|\/div|\/h\d|\/ul|\/ol)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<[^>]+>/g, ' '))
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
}

// ── Claves y links ──
// La misma oferta no se repite: se compara por el número de la oferta (Bumeran y ZonaJobs comparten los números).
export function claveOferta(link) {
  const l = String(link ?? '')
  let m = l.match(/linkedin\.com\/jobs\/view\/(?:[^/?#]*-)?(\d{6,})/)
  if (m) return `li:${m[1]}`
  m = l.match(/(?:bumeran|zonajobs)\.com\.ar\/empleos\/.*?-(\d+)\.html/)
  if (m) return `nv:${m[1]}`
  m = l.match(/computrabajo\.com\/ofertas-de-trabajo\/.*-([0-9A-F]{20,})/i)
  if (m) return `ct:${m[1].toUpperCase()}`
  return l.split(/[?#]/)[0].replace(/\/$/, '')
}

export function slug(s) {
  return normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// dd-mm-aaaa (Bumeran) → aaaa-mm-dd. Lo que no se entiende queda vacío.
export function fechaNavent(s) {
  const m = String(s ?? '').match(/^(\d{2})-(\d{2})-(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}

// "Buenos Aires, Buenos Aires Province, Argentina" → "Buenos Aires"; "Capital Federal, Buenos Aires" → "CABA".
export function lugarSimple(lugar, texto = '') {
  const l = String(lugar ?? '').trim()
  if (/\bremot|\bremote\b/i.test(l) || /\b(100\s*%\s*remot|full[\s-]?remote|trabajo remoto)/i.test(normal(texto))) return 'Remoto'
  const primero = l.split(',')[0].trim()
  if (/^(capital federal|caba|ciudad autonoma de buenos aires)$/i.test(normal(primero))) return 'CABA'
  if (/^(argentina|buenos aires province|provincia de buenos aires)$/i.test(normal(primero))) return 'Buenos Aires'
  return primero || 'Sin dato'
}

// ── LinkedIn (sin iniciar sesión) ──
export const urlListaLinkedin = termino =>
  `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(termino)}&location=Argentina&f_TPR=r604800&start=0`
export const urlDetalleLinkedin = id => `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`

const sacar = (html, re) => { const m = html.match(re); return m ? textoPlano(m[1]).replace(/\n/g, ' ').trim() : '' }

export function leerListaLinkedin(html) {
  const ofertas = []
  for (const tarjeta of String(html ?? '').split(/<li[\s>]/).slice(1)) {
    const a = tarjeta.match(/<a[^>]*class="[^"]*base-card__full-link[^"]*"[^>]*href="([^"]+)"/) || tarjeta.match(/href="([^"]*\/jobs\/view\/[^"]+)"/)
    if (!a) continue
    const link = decodificar(a[1]).split('?')[0]
    const id = link.match(/(\d{6,})\/?$/)?.[1]
    if (!id) continue
    ofertas.push({
      portal: 'Linkedin', id, link,
      titulo: sacar(tarjeta, /<h3[^>]*>([\s\S]*?)<\/h3>/),
      empresa: sacar(tarjeta, /<h4[^>]*>([\s\S]*?)<\/h4>/),
      lugar: sacar(tarjeta, /<span[^>]*job-search-card__location[^>]*>([\s\S]*?)<\/span>/),
      fecha: tarjeta.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})/)?.[1] ?? '',
    })
  }
  return ofertas
}

// null si la página no trae la descripción (por ejemplo, cuando LinkedIn frena las consultas).
export function leerDetalleLinkedin(html) {
  const h = String(html ?? '')
  const m = h.match(/class="[^"]*show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/)
  const cerrada = /no longer accepting applications|ya no se aceptan solicitudes|closed-job/i.test(h)
  if (!m) return cerrada ? { descripcion: '', cerrada } : null
  return { descripcion: textoPlano(m[1]), cerrada }
}

// ── Bumeran / ZonaJobs ──
export const SITIOS_NAVENT = {
  Bumeran: { host: 'https://www.bumeran.com.ar', id: 'BMAR' },
  ZonaJobs: { host: 'https://www.zonajobs.com.ar', id: 'ZJAR' },
}
export const cuerpoBusquedaNavent = termino =>
  ({ filtros: [], busquedaExtendida: false, tipoDetalle: 'full', withHome: false, internacional: false, query: termino })

export function ofertaNavent(c, portal) {
  const empresa = c.confidencial ? 'Empresa sin nombre' : String(c.empresa ?? '').trim() || 'Empresa sin nombre'
  const titulo = String(c.titulo ?? '').trim()
  return {
    portal, id: String(c.id), titulo, empresa,
    lugar: String(c.localizacion ?? ''),
    fecha: fechaNavent(c.fechaPublicacion),
    link: `${SITIOS_NAVENT[portal].host}/empleos/${slug(`${titulo} ${c.confidencial ? 'confidencial' : empresa}`)}-${c.id}.html`,
    descripcion: textoPlano(c.detalle),
  }
}

const nombreDe = x => (x && typeof x === 'object' ? String(x.nombre ?? x.descripcion ?? '') : String(x ?? ''))
const marca = d => (d?.excluyente ? ' (excluyente)' : ' (no excluyente)')

// La ficha completa: descripción y los requisitos que la empresa cargó en el formulario (estudios, años).
export function textoFichaNavent(ficha) {
  const a = ficha?.aviso
  if (!a) return null
  const lineas = [textoPlano(a.descripcion)]
  const req = a.requisitos ?? {}
  const edu = req.educacion
  if (edu?.tipoEstudio) lineas.push(`Estudios: ${nombreDe(edu.tipoEstudio)} ${nombreDe(edu.estadoEstudio)} ${nombreDe(edu.areaEstudio ?? edu.area)}`.replace(/\s+/g, ' ').trim() + marca(edu))
  const exp = req.experiencia
  if (Number.isFinite(exp?.minimo) && exp.minimo >= 12) lineas.push(`${Math.floor(exp.minimo / 12)} años de experiencia${marca(exp)}`)
  return { descripcion: lineas.filter(Boolean).join('\n'), cerrada: a.estado ? a.estado !== 'activo' : false }
}

// ── Computrabajo (HTML armado en el servidor; la búsqueda es difusa, por eso después se filtra por título) ──
export const CT_BASE = 'https://ar.computrabajo.com'
export const urlListaComputrabajo = termino => `${CT_BASE}/trabajo-de-${slug(termino)}`

// "Hace 2 días" / "Ayer" / "Hace 5 horas" → aaaa-mm-dd. Lo que no se entiende queda vacío.
export function fechaRelativa(txt, hoy) {
  const t = normal(txt)
  const dias = /hoy|instante|segundo|minuto|hora/.test(t) ? 0 : /ayer/.test(t) ? 1 : Number(t.match(/hace\s+(\d+)\s+dia/)?.[1] ?? NaN)
  if (!Number.isFinite(dias)) return ''
  return new Date(Date.parse(`${hoy}T12:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10)
}

export function leerListaComputrabajo(html, hoy) {
  const ofertas = []
  for (const art of String(html ?? '').split(/<article\s+class="box_offer/).slice(1)) {
    const a = art.match(/<h2[^>]*>\s*<a[^>]*href="([^"#]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/)
    if (!a) continue
    const link = a[1].startsWith('/') ? CT_BASE + a[1] : a[1]
    const id = art.match(/data-id='([0-9A-F]+)'/i)?.[1] ?? link.match(/-([0-9A-F]{20,})$/i)?.[1]
    if (!id) continue
    const empresa = sacar(art, /<a[^>]*offer-grid-article-company-url[^>]*>([\s\S]*?)<\/a>/)
    ofertas.push({
      portal: 'Computrabajo', id, link,
      titulo: textoPlano(a[2]).replace(/\n/g, ' '),
      empresa: empresa || 'Empresa sin nombre',
      lugar: sacar(art, /<p class="fs16 fc_base mt5">\s*<span class="mr10">([\s\S]*?)<\/span>/),
      fecha: fechaRelativa(sacar(art, /<p class="[^"]*fc_aux[^"]*">([\s\S]*?)<\/p>/), hoy),
    })
  }
  return ofertas
}

// La descripción del aviso y sus requerimientos (lo que sigue, "Palabras clave" y demás, es del sitio).
export function leerDetalleComputrabajo(html) {
  const h = String(html ?? '')
  const i = h.indexOf('div-link="oferta"')
  if (i < 0) return /ya no est[aá] disponible|oferta (ha )?finalizad|no se encuentra activa/i.test(h) ? { descripcion: '', cerrada: true } : null
  const bloque = h.slice(i).split(/<p class="fc_aux fs13[^"]*">\s*Palabras clave|<p class="fc_aux fs13">/)[0]
  const descripcion = textoPlano(bloque.replace(/^[^>]*>/, ''))
  return descripcion ? { descripcion, cerrada: false } : null
}

// ── Criterios ──
// Lo que se ve en el título ya alcanza para descartar sin gastar IA.
const TITULO_JEFE = /\b(gerente|jefe|jefa|jefatura|head|director[a]?|manager|vp|vice\s*president)\b/
const TITULO_VENTA = /\b(vendedor[a]?|ventas|sales|comercial(es)?|telemarketer|televent\w*|call\s*center|productor[a]?\s+(asesor|de seguros)|asesor[a]?\s+de\s+seguros|broker)\b/
const TITULO_ESTUDIANTE = /\b(estudiante|student|paralegal|pasant\w*|intern\w*|trainee|asistente|assistant|administrativ\w*|auxiliar)\b/
const TITULO_ABOGADO = /\b(abogad[oa]s?|lawyer|attorney|counsel|letrad[oa])\b/
const TITULO_OTRO_RUBRO = /\b(desarrollador[a]?|developer|programador[a]?|ingenier[oa]|engineer|devops|infraestructura|cloud|soporte tecnico|medic[oa]|enfermer[oa]|odontolog\w*|contador[a]?|chofer|repartidor[a]?|operari[oa]|cajer[oa]|mozo|moza|cociner[oa]|vigilador[a]?|seguridad fisica|docente|profesor[a]?|disenador[a]?|designer|data scientist)\b/

// LinkedIn busca la palabra también en la descripción y trae mucho de otra cosa: el título tiene que ser de sus temas.
const TITULO_TEMA = /(fraud|fraude|compliance|cumplimiento|\baml\b|\bkyc\b|know your customer|\bpla\b|lavado|anti[\s-]?money|riesgo|\brisk\b|siniestr|claims?\b|seguros?\b|insurance|asegurador|liquidador|legal|legales|abogac|paralegal|derecho|\blaw\b|juridic|judicial|investigaci|investigation|prevenci|monitoreo|monitoring|etica|ethics|integridad|integrity|sancion|sanction|due diligence|onboarding|reclamo)/

export function descartePorTitulo(titulo) {
  const t = normal(titulo)
  if (!t.trim()) return 'sin título'
  if (TITULO_JEFE.test(t)) return 'es de gerente o jefe'
  if (TITULO_VENTA.test(t)) return 'es de ventas'
  if (TITULO_ABOGADO.test(t) && !TITULO_ESTUDIANTE.test(t)) return 'es para abogado/a recibido/a'
  if (TITULO_OTRO_RUBRO.test(t) && !/legal|abogac|derecho|juridic|siniestr|fraud/.test(t)) return 'es de otro rubro'
  if (!TITULO_TEMA.test(t)) return 'no es de sus búsquedas'
  return null
}

const PIDE_TITULO = /\b(graduad[oa]s?|recibid[oa]s?|egresad[oa]s?|titulo\s+(de\s+)?(abogad[oa]|universitario|de grado)|abogad[oa]s?\s+(recibid|matriculad|con matricula)|matricula(d[oa])?|(law\s+)?degree|bachelor'?s?|licenciatura|universitario\s+graduado|universitario\s+completo)\b/
const BLANDO = /(estudiante|student|avanzad[oa]|en curso|cursando|ultimo ano|ultimos anos|o carrera|deseable|valora\w*|nice[\s-]to[\s-]have|preferred|preferentemente|preferably|\bplus\b|no excluyente|suma|ideally|bonus)/

// Si alguna línea pide el título como obligatorio (y no acepta estudiantes ni lo pone como deseable): no va.
export function descartePorRequisitos(descripcion) {
  for (const linea of String(descripcion ?? '').split(/\n|(?<=[.;])\s+/)) {
    const l = normal(linea)
    if (PIDE_TITULO.test(l) && !BLANDO.test(l)) return `pide título: «${linea.trim().slice(0, 140)}»`
  }
  return null
}

// ── IA: el último filtro y el título en castellano simple ──
export function mensajesIA(o) {
  return [
    { role: 'system', content: `Revisás ofertas de trabajo para una estudiante de Abogacía de Buenos Aires a la que le faltan 3 finales: NO es graduada ni tiene matrícula.
Busca: (1) prevención de fraude y compliance (AML/PLA, KYC, investigación de fraude, riesgo operacional), (2) prevención de fraude en seguros (siniestros, verificación y liquidación de siniestros), (3) puestos para estudiantes de Abogacía (paralegal, asistente legal, pasantías).
NO VA si: pide como obligatorio estar graduada, título, recibida, matrícula, "degree" o "bachelor" requerido; pide más de 5 años de experiencia; es de gerente o jefe; es de ventas; es de otro rubro (sistemas, salud, gastronomía, logística, etc.) o no tiene que ver con las tres búsquedas.
SÍ VA si el título aparece como "valoramos", "nice to have", "preferred" o "deseable", o si acepta estudiantes avanzados. Ella tiene experiencia laboral: pedir hasta 5 años de experiencia NO descarta. La zona no descarta.
Contestá SOLO un JSON: {"va": true|false, "motivo": "una frase corta en castellano", "puesto": "el puesto en castellano y simple, sin siglas raras, máximo 70 letras", "area": "Fraude y compliance" | "Seguros" | "Legal"}` },
    { role: 'user', content: `Título: ${o.titulo}\nEmpresa: ${o.empresa}\nLugar: ${o.lugar}\n\nDescripción:\n${String(o.descripcion || '(sin descripción: decidí por el título)').slice(0, 6000)}` },
  ]
}

export function areaPorPalabras(texto) {
  const t = normal(texto)
  if (/siniestr|liquidador|asegurador|seguros?\b|insurance|claims/.test(t)) return 'Seguros'
  if (/fraud|compliance|aml|kyc|\bpla\b|lavado|riesgo|cumplimiento|investigaci/.test(t)) return 'Fraude y compliance'
  return 'Legal'
}

export function leerVeredicto(contenido, o) {
  const texto = String(contenido ?? '')
  const m = texto.match(/\{[\s\S]*\}/)
  if (!m) return null
  let j
  try { j = JSON.parse(m[0]) } catch { return null }
  if (typeof j.va !== 'boolean') return null
  const puesto = String(j.puesto ?? '').trim().slice(0, 90) || o.titulo
  return {
    va: j.va,
    motivo: String(j.motivo ?? '').trim().slice(0, 300),
    puesto,
    area: AREAS.includes(j.area) ? j.area : areaPorPalabras(`${o.titulo} ${puesto}`),
  }
}

// ── Planilla ──
export const fila = (o, v, hoy) => [o.fecha || hoy, v.puesto, o.empresa || 'Empresa sin nombre', lugarSimple(o.lugar, o.descripcion), o.portal, o.link, v.area]

// Junta lo que ya estaba (también lo cargado a mano) con lo nuevo: sin repetidas por link, sin las de más de 30 días
// y de la más nueva a la más vieja. Devuelve las filas y cuántas se borraron por viejas.
export function combinarFilas(existentes = [], nuevas = [], hoy) {
  const limite = new Date(Date.parse(`${hoy}T00:00:00Z`) - DIAS_VIGENCIA * 86_400_000).toISOString().slice(0, 10)
  const vistas = new Set()
  const filas = []
  let viejas = 0
  for (const f of [...existentes, ...nuevas]) {
    if (!f?.[5]) continue
    const clave = claveOferta(f[5])
    if (vistas.has(clave)) continue
    vistas.add(clave)
    const fecha = String(f[0] ?? '').slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha < limite) { viejas++; continue }
    filas.push(Array.from({ length: 7 }, (_, i) => String(f[i] ?? '')))
  }
  filas.sort((a, b) => b[0].localeCompare(a[0]))
  return { filas, viejas }
}

// ── Mail para Debi: corto y claro, para no volverla loca ──
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const escapar = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function asuntoMail(n) {
  return n === 1 ? 'Hay 1 oferta nueva para vos' : `Hay ${n} ofertas nuevas para vos`
}

export function cuerpoMail(nuevas, linkPlanilla) {
  const items = nuevas.map(f => `<li style="margin-bottom:10px"><strong>${escapar(f[1])}</strong><br>${escapar(f[2])} · ${escapar(f[3])} · <a href="${escapar(f[5])}">Ver oferta</a></li>`).join('')
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#222">
<p>¡Hola, Debi!</p>
<p>${nuevas.length === 1 ? 'Apareció una oferta nueva que te puede servir:' : `Aparecieron ${nuevas.length} ofertas nuevas que te pueden servir:`}</p>
<ul style="padding-left:18px">${items}</ul>
<p>Están todas juntas en tu planilla, de la más nueva a la más vieja:<br><a href="${escapar(linkPlanilla)}" style="font-size:18px">Abrir mi planilla de ofertas</a></p>
<p>BOOCA</p>
<p style="color:#777;font-size:13px">Este mail sale solo cuando hay ofertas nuevas.</p>
</div>`
}

// Mensaje listo para la API de Gmail (campo raw, base64url).
export function mailCrudo({ para, asunto, html }) {
  const msg = [
    `To: ${para}`,
    `Subject: =?UTF-8?B?${b64(asunto)}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(html).replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n')
  return b64(msg).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const SCOPE_MAIL = 'https://www.googleapis.com/auth/gmail.send'
export const SCOPE_HOJAS = 'https://www.googleapis.com/auth/spreadsheets'
export const tiene = (scopes, scope) => Array.isArray(scopes) && scopes.includes(scope)

// Pide solo el permiso de mandar mails; include_granted_scopes conserva los que ya tenía la conexión de Google.
export function urlPermisoMail({ clientId, redirectUri, state }) {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  u.searchParams.set('client_id', clientId)
  u.searchParams.set('redirect_uri', redirectUri)
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('scope', SCOPE_MAIL)
  u.searchParams.set('access_type', 'offline')
  u.searchParams.set('prompt', 'consent')
  u.searchParams.set('include_granted_scopes', 'true')
  u.searchParams.set('state', state)
  return u.toString()
}

export const PARAMETROS_DEFECTO = { planilla: '', mail_para: '', max_ia_por_corrida: 25 }
export function leerParametros(p) {
  const x = p && typeof p === 'object' ? p : {}
  return {
    planilla: String(x.planilla ?? '').trim(),
    mail_para: String(x.mail_para ?? '').trim(),
    max_ia_por_corrida: Number.isFinite(x.max_ia_por_corrida) ? Math.max(1, Math.min(60, x.max_ia_por_corrida)) : PARAMETROS_DEFECTO.max_ia_por_corrida,
  }
}
export const mailValido = m => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)

// ── La búsqueda la hace la GitHub Action radar-debi (a los servidores de Supabase los portales los bloquean) ──
// Se identifica con su token OIDC firmado por GitHub: no hay ningún secreto guardado en el repo.
export const OIDC = {
  emisor: 'https://token.actions.githubusercontent.com',
  audiencia: 'radar-debi',
  repositorio: 'portelachaindaniela-collab/second-brain',
  workflow: 'portelachaindaniela-collab/second-brain/.github/workflows/radar-debi.yml@refs/heads/master',
}
export const oidcValido = c => c?.repository === OIDC.repositorio && c?.workflow_ref === OIDC.workflow

// Lo que manda la Action: solo ofertas de los cuatro portales, con los textos acotados.
export const MAX_OFERTAS_RECIBIDAS = 200
const PORTALES = ['Linkedin', 'Bumeran', 'ZonaJobs', 'Computrabajo']
const corto = (s, n) => String(s ?? '').trim().slice(0, n)
export function ofertasRecibidas(lista) {
  if (!Array.isArray(lista)) return null
  const ofertas = []
  for (const o of lista.slice(0, MAX_OFERTAS_RECIBIDAS)) {
    if (!o || !PORTALES.includes(o.portal) || !/^(li|nv|ct):/.test(claveOferta(o.link))) continue
    ofertas.push({
      portal: o.portal, id: corto(o.id, 60), link: corto(o.link, 500), titulo: corto(o.titulo, 200),
      empresa: corto(o.empresa, 150) || 'Empresa sin nombre', lugar: corto(o.lugar, 150),
      fecha: /^\d{4}-\d{2}-\d{2}$/.test(o.fecha) ? o.fecha : '',
      detalle: typeof o.descripcion === 'string' ? { descripcion: corto(o.descripcion, 12000), cerrada: o.cerrada === true } : null,
    })
  }
  return ofertas
}
