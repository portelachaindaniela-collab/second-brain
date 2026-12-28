// Mesa de trabajo de Piezas: Daniela escribe en el medio y cada red muestra ese texto con su forma. Acá está lo que se
// calcula sin tocar la base. Cada red es una fila de up_variantes; en contenido.modo queda de dónde sale su texto:
// 'editor' (la preparó la IA), 'texto' (sigue lo que se escribe en el medio) o 'propia' (escrita solo para esa red).
// contenido.editor guarda la versión de la IA, para poder volver a ella.
import { vistaDe } from './piezas.mjs'

export const REDES_MESA = ['x', 'video', 'linkedin', 'instagram', 'web']
export const NOMBRE_MESA = { x: 'X', video: 'Reel', linkedin: 'LinkedIn', instagram: 'Instagram', web: 'Web' }
export const FUENTE_PROPIA = 'Escrita por vos'
const FORMATO = { x: 'x', video: 'reel', linkedin: 'linkedin', instagram: 'carrusel', web: 'web' }

const parrafos = t => String(t ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
// El punto corta la oración solo si después hay un espacio: así no se parten «3.000» ni las direcciones web.
const oraciones = t => t.split(/\n+/).flatMap(l => l.split(/(?<=[.!?…])\s+/)).map(s => s.trim()).filter(Boolean)

function partir(texto, max) {
  const partes = []
  let s = texto
  while (s.length > max) {
    const i = s.lastIndexOf(' ', max)
    const corte = i > 0 ? i : max
    partes.push(s.slice(0, corte).trim())
    s = s.slice(corte).trim()
  }
  if (s) partes.push(s)
  return partes
}

// Los párrafos tal cual si entran; los largos se parten por oraciones hasta llenar el máximo.
export function enTramos(texto, max) {
  const tramos = []
  for (const p of parrafos(texto)) {
    if (p.length <= max) { tramos.push(p); continue }
    let actual = ''
    for (const s of oraciones(p).flatMap(o => partir(o, max))) {
      if (actual && actual.length + 1 + s.length > max) { tramos.push(actual); actual = s }
      else actual = actual ? `${actual} ${s}` : s
    }
    if (actual) tramos.push(actual)
  }
  return tramos
}

// El texto del medio con la forma de una red, en el mismo formato que escribe el editor.
export function desdeBase(red, base, titulo) {
  const t = String(base ?? '').trim()
  const formato = FORMATO[red]
  if (!t) return { texto: '', contenido: { formato } }
  if (red === 'x') {
    const posts = enTramos(t, 280)
    return { texto: posts.length === 1 ? posts[0] : posts.map((p, i) => `${i + 1}/ ${p}`).join('\n\n'), contenido: { formato, posts } }
  }
  if (red === 'instagram') {
    const placas = [...(titulo ? [{ titulo, texto: '' }] : []), ...enTramos(t, 170).map(texto => ({ titulo: '', texto }))]
    return { texto: `${placas.map((p, i) => `Placa ${i + 1}. ${p.titulo}\n${p.texto}`.trim()).join('\n\n')}\n\nCaption:\n${t}`, contenido: { formato, placas, caption: t } }
  }
  if (red === 'video') {
    const escenas = oraciones(t).flatMap(o => partir(o, 90)).map(texto => ({ texto, fondo: '' }))
    return { texto: escenas.map((e, i) => `Escena ${i + 1}. ${e.texto}`).join('\n\n'), contenido: { formato, escenas, caption: '' } }
  }
  if (red === 'web') return { texto: [titulo, ...parrafos(t)].filter(Boolean).join('\n\n'), contenido: { formato } }
  return { texto: t, contenido: { formato } }
}

export const modoDe = v => v.contenido?.modo ?? (v.contenido?.editado ? 'propia' : 'editor')

function versionDelEditor(v) {
  if (v.contenido?.editor) return v.contenido.editor
  return modoDe(v) === 'editor' && v.texto ? { texto: v.texto, contenido: v.contenido, alertas: v.alertas ?? [] } : undefined
}
const con = (v, texto, contenido, modo) => {
  const editor = versionDelEditor(v)
  return { ...v, texto, contenido: { ...contenido, modo, ...(editor && { editor }) }, alertas: [] }
}

export const seguirTexto = (v, base, titulo) => {
  const d = desdeBase(v.red, base, titulo)
  return con(v, d.texto, d.contenido, 'texto')
}
export const escribirPropia = (v, texto) => con(v, texto, { formato: v.contenido?.formato ?? FORMATO[v.red], editado: true }, 'propia')
export function volverAlEditor(v) {
  const e = versionDelEditor(v)
  return e ? { ...v, texto: e.texto, contenido: { ...e.contenido, modo: 'editor' }, alertas: e.alertas ?? [] } : v
}
export const tieneEditor = v => Boolean(versionDelEditor(v))

// Al escribir en el medio cambian todas menos las aprobadas, las que ya están en el calendario y las escritas aparte.
export const cambiaConElTexto = v => v.estado === 'borrador' && modoDe(v) !== 'propia'

// Cómo se abre una pieza: el texto del medio y una fila por red (las que faltan arrancan siguiendo el texto).
export function abrirMesa(pieza, variantes) {
  const de = red => variantes.find(v => v.red === red && !v.nombre)
  const yaEscrita = variantes.some(v => v.contenido?.modo)
  const base = (yaEscrita ? null : de('linkedin')?.texto) ?? pieza.resumen ?? ''
  const redes = {}
  for (const red of REDES_MESA) redes[red] = de(red) ?? seguirTexto({ red, nombre: '', estado: 'borrador', contenido: null }, base, pieza.titulo)
  return { titulo: pieza.titulo, pilar: pieza.pilar, base, redes }
}

// Lo que se pasa de largo, para avisar mientras escribe.
export function avisoDeLargo(v) {
  const d = vistaDe(v)
  if (v.red === 'x' && d.posts.some(p => p.length > 280)) return 'Hay un post que pasa los 280 caracteres.'
  if (v.red === 'x' && d.posts.length > 3) return `Son ${d.posts.length} posts; tu formato es de 3.`
  if (v.red === 'instagram' && d.placas.length > 7) return `Son ${d.placas.length} placas; tu máximo es 7.`
  if (v.red === 'instagram' && d.caption.length > 2200) return 'El caption pasa los 2.200 caracteres.'
  if (v.red === 'video' && d.escenas.length > 8) return `Son ${d.escenas.length} escenas; tu máximo es 8.`
  if (v.red === 'linkedin' && v.texto.length > 3000) return 'Pasa los 3.000 caracteres.'
  return ''
}

// Al calendario va solo lo que esa pantalla conoce. Si se escribió a mano manda el texto.
export function contenidoParaCalendario(v) {
  const { modo: _modo, editor: _editor, ...c } = v.contenido ?? {}
  return c.editado ? { formato: c.formato ?? FORMATO[v.red] } : c
}

// La pieza con la que se abre una hoja: la primera armada que no se mandó al calendario; si no, la primera armada.
export function piezaInicial(piezas) {
  const armadas = piezas.filter(p => p.up_variantes.length)
  return armadas.find(p => !p.up_variantes.some(v => v.estado === 'enviada')) ?? armadas[0] ?? piezas[0] ?? null
}
