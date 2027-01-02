import { PDFDocument, cmyk, degrees } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { hyphenateSync } from 'hyphen/es'
import normal from './fuentes/CrimsonText_400Regular.ttf?url'
import italica from './fuentes/CrimsonText_400Regular_Italic.ttf?url'
import negrita from './fuentes/CrimsonText_700Bold.ttf?url'
import negritaItalica from './fuentes/CrimsonText_700Bold_Italic.ttf?url'
import titulo from './fuentes/Outfit_900Black.ttf?url'

const FUENTES = { normal, italica, negrita, negritaItalica, titulo }
// Tintas de imprenta (cian, magenta, amarillo, negro) y su parecido en pantalla.
const TINTAS = { negro: [0, 0, 0, 1], blanco: [0, 0, 0, 0], celeste: [0.5, 0.1, 0, 0], sol: [0, 0.16, 0.8, 0], coral: [0, 0.75, 0.75, 0] }
export const PANTALLA = { negro: '#1b1714', blanco: '#fffdf8', celeste: '#7ccbff', sol: '#ffd23f', coral: '#ff6242' }
export const familiaDe = fuente => `libro-${fuente}`

async function nuevoPdf(datos) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const letras = {}
  for (const [k, b] of Object.entries(datos)) letras[k] = await pdf.embedFont(b, { subset: true })
  return { pdf, letras }
}

// Trae las letras una vez: las mismas miden, se ven en pantalla y van adentro del PDF.
export async function prepararImprenta() {
  const bytes = Object.fromEntries(await Promise.all(Object.entries(FUENTES).map(async ([k, url]) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error('No se pudieron cargar las letras del libro.')
    return [k, await r.arrayBuffer()]
  })))
  await Promise.all(Object.entries(bytes).map(async ([k, b]) => { document.fonts.add(await new FontFace(familiaDe(k), b.slice(0)).load()) }))
  const { letras } = await nuevoPdf(bytes)
  const medidas = new Map()
  const medir = (fuente, texto, tam) => {
    const clave = fuente + '|' + texto
    let m = medidas.get(clave)
    if (m === undefined) medidas.set(clave, m = letras[fuente].widthOfTextAtSize(texto, 1000) / 1000)
    return m * tam
  }
  const conocidas = new Set(letras.normal.getCharacterSet())
  const cortar = palabra => {
    const [, antes, medio, despues] = palabra.match(/^([^\p{L}]*)(\p{L}{5,})([^\p{L}]*)$/u) ?? []
    if (!medio) return [palabra]
    const s = hyphenateSync(medio).split('\u00ad')
    s[0] = antes + s[0]; s[s.length - 1] += despues
    return s
  }
  return { bytes, medir, cortar, conocidas }
}

function dibujar(hoja, items, alto, letras) {
  for (const i of items) {
    const color = cmyk(...TINTAS[i.color])
    if (i.t === 'rect') hoja.drawRectangle({ x: i.x, y: alto - i.y - i.alto, width: i.ancho, height: i.alto, color })
    else if (i.t === 'circulo') hoja.drawCircle({ x: i.x, y: alto - i.y, size: i.r, color })
    else hoja.drawText(i.texto, { x: i.x, y: alto - i.y, size: i.tam, font: letras[i.fuente], color, rotate: i.giro ? degrees(-90) : undefined })
  }
}

export async function pdfInterior({ bytes }, { hojas, ancho, alto }, datos) {
  const { pdf, letras } = await nuevoPdf(bytes)
  pdf.setTitle(datos.titulo || 'Mi libro'); pdf.setAuthor(datos.autoria || ''); pdf.setLanguage('es-AR')
  for (const h of hojas) dibujar(pdf.addPage([ancho, alto]), h.items, alto, letras)
  return pdf.save()
}

export async function pdfTapa({ bytes }, { items, ancho, alto, sangrado }, datos) {
  const { pdf, letras } = await nuevoPdf(bytes)
  pdf.setTitle(`${datos.titulo || 'Mi libro'} (tapa)`); pdf.setAuthor(datos.autoria || '')
  const hoja = pdf.addPage([ancho, alto])
  hoja.setBleedBox(0, 0, ancho, alto)
  hoja.setTrimBox(sangrado, sangrado, ancho - 2 * sangrado, alto - 2 * sangrado)
  dibujar(hoja, items, alto, letras)
  return pdf.save()
}
