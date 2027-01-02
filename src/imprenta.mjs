// Compone el libro hoja por hoja, como sale de la imprenta. Lo mismo se dibuja en pantalla y en el PDF.
// Medidas en puntos, con el cero arriba a la izquierda. Sin red, sin React y sin PDF: quien llama pasa cómo medir y cortar palabras.
export const mm = n => n * 72 / 25.4

export const FORMATOS = [
  { id: 'a5', nombre: '14,8 × 21 cm (A5)', ancho: 148, alto: 210 },
  { id: '14x20', nombre: '14 × 20 cm', ancho: 140, alto: 200 },
  { id: '16x23', nombre: '16 × 23 cm', ancho: 160, alto: 230 },
]
export const formatoDe = id => FORMATOS.find(f => f.id === id) ?? FORMATOS[0]
export const DATOS_VACIOS = { titulo: '', subtitulo: '', autoria: '', dedicatoria: '', contratapa: '', isbn: '', formato: 'a5', lomo_mm: null }

const TAM = 11, RENGLON = 15, SANGRIA = 14
const ARRIBA = mm(20), ABAJO = mm(21), ADENTRO = mm(20), AFUERA = mm(16)
const SANGRADO_TAPA = 5 // mm de color que sobran alrededor de la tapa para que la corten
const HOJA_MM = 0.11 // grosor de una hoja de 80 g

const fuenteDe = marcas => {
  const negrita = marcas.includes('bold'), italica = marcas.includes('italic')
  return negrita ? (italica ? 'negritaItalica' : 'negrita') : italica ? 'italica' : 'normal'
}

// El contenido de un párrafo como palabras; cada palabra, una o más piezas con su letra. '\n' es un salto pedido.
export function palabrasDe(nodos = [], { limpiar = t => t, siempre = [] } = {}) {
  const palabras = []
  let actual = null
  for (const n of nodos) {
    if (n.type === 'hardBreak') { palabras.push('\n'); actual = null; continue }
    if (n.type !== 'text') continue
    const marcas = [...siempre, ...(n.marks ?? []).map(m => m.type)]
    const pieza = { fuente: fuenteDe(marcas), subrayado: marcas.includes('underline'), tachado: marcas.includes('strike') }
    for (const trozo of limpiar(n.text ?? '').split(/([ \t\r\n]+)/)) {
      if (!trozo) continue
      if (/^[ \t\r\n]+$/.test(trozo)) { actual = null; continue }
      if (!actual) palabras.push(actual = [])
      actual.push({ ...pieza, texto: trozo })
    }
  }
  return palabras
}

// Parte las palabras en renglones. Corta con guion si hace falta y, si algo no entra ni solo (un link), por letras.
export function enRenglones(palabras, { ancho, tam = TAM, sangria = 0, medir, cortar = p => [p] }) {
  const largo = p => p.reduce((s, x) => s + medir(x.fuente, x.texto, tam), 0)
  const espacio = medir('normal', ' ', tam)
  const renglones = []
  let linea = [], usado = 0
  const limite = () => ancho - (renglones.length ? 0 : sangria)
  const cerrar = fin => { renglones.push({ palabras: linea, usado, fin }); linea = []; usado = 0 }
  const sumar = p => { usado += (linea.length ? espacio : 0) + largo(p); linea.push(p) }
  const cola = [...palabras].reverse()
  while (cola.length) {
    const p = cola.pop()
    if (p === '\n') { cerrar(true); continue }
    const libre = limite() - usado - (linea.length ? espacio : 0)
    if (largo(p) <= libre + 0.01) { sumar(p); continue }
    if (p.length === 1) {
      const silabas = cortar(p[0].texto)
      let k = silabas.length - 1
      while (k > 0 && medir(p[0].fuente, silabas.slice(0, k).join('') + '-', tam) > libre) k--
      if (k > 0) {
        sumar([{ ...p[0], texto: silabas.slice(0, k).join('') + '-' }])
        cola.push([{ ...p[0], texto: silabas.slice(k).join('') }]); cerrar(false); continue
      }
    }
    if (linea.length) { cola.push(p); cerrar(false); continue }
    const letras = [...p[0].texto]
    let k = letras.length - (p.length === 1 ? 1 : 0)
    while (k > 1 && medir(p[0].fuente, letras.slice(0, k).join(''), tam) > libre) k--
    sumar([{ ...p[0], texto: letras.slice(0, k).join('') }])
    const resto = [...(k < letras.length ? [{ ...p[0], texto: letras.slice(k).join('') }] : []), ...p.slice(1)]
    if (resto.length) cola.push(resto)
    cerrar(false)
  }
  if (linea.length) cerrar(true)
  return renglones
}

// Un renglón ya ubicado. Parejo de los dos lados, salvo el último del párrafo o si quedarían agujeros.
function dibujarRenglon(r, { x, y, ancho, tam, medir, alinear, color }) {
  const espacio = medir('normal', ' ', tam)
  const sobra = ancho - r.usado, huecos = r.palabras.length - 1
  const estirar = alinear === 'parejo' && !r.fin && huecos > 0 && sobra / huecos < espacio * 3 ? sobra / huecos : 0
  let cx = x + (alinear === 'center' ? sobra / 2 : alinear === 'right' ? sobra : 0)
  const items = []
  for (const palabra of r.palabras) {
    for (const p of palabra) {
      const w = medir(p.fuente, p.texto, tam)
      items.push({ t: 'texto', x: cx, y, texto: p.texto, fuente: p.fuente, tam, color })
      if (p.subrayado) items.push({ t: 'rect', x: cx, y: y + 1.6, ancho: w, alto: 0.5, color })
      if (p.tachado) items.push({ t: 'rect', x: cx, y: y - tam * 0.25, ancho: w, alto: 0.5, color })
      cx += w
    }
    cx += espacio + estirar
  }
  return items
}

// capitulos: [{ titulo, docs: [{ titulo, contenido }] }] → { hojas: [{ items }], indice, ancho, alto }
export function componer({ datos, capitulos, medir, cortar, limpiar = t => t, anio }) {
  const f = formatoDe(datos.formato)
  const ancho = mm(f.ancho), alto = mm(f.alto)
  const caja = ancho - ADENTRO - AFUERA
  const filas = Math.floor((alto - ARRIBA - ABAJO) / RENGLON)
  const hojas = []
  const limpio = t => limpiar(t ?? '').replace(/\s+/g, ' ').trim()
  const titulo = limpio(datos.titulo) || 'Mi libro'
  const izquierda = () => hojas.length % 2 ? ADENTRO : AFUERA // las impares van a la derecha, con el lomo a la izquierda
  let hoja = null, fila = 0
  const abrir = (x = {}) => { hojas.push(hoja = { items: [], ...x }); fila = 0 }
  const aImpar = () => { while (hojas.length % 2) hojas.push({ items: [] }) }
  const yDe = n => ARRIBA + n * RENGLON + TAM

  const suelto = (texto, { fuente = 'normal', tam = TAM, y, alinear = 'center', color = 'negro', paso = tam * 1.2 }) => {
    const lineas = enRenglones(palabrasDe([{ type: 'text', text: texto }]), { ancho: caja, tam, medir: (_, t, s) => medir(fuente, t, s) })
    for (const r of lineas) {
      const comoEs = { ...r, palabras: r.palabras.map(p => p.map(z => ({ ...z, fuente }))) }
      hoja.items.push(...dibujarRenglon(comoEs, { x: izquierda(), y, ancho: caja, tam, medir: (_, t, s) => medir(fuente, t, s), alinear, color })); y += paso
    }
    return y
  }

  function renglones(lineas, { sangria = 0, izq = 0, der = 0, tam = TAM, alinear = 'parejo', marca, cabecera, seguir = {} }) {
    const n = lineas.length
    for (let i = 0; i < n; i++) {
      const quedan = filas - fila
      // Ni un renglón solo al pie ni uno solo arriba de la hoja siguiente; un título nunca queda sin su texto.
      const solo = (i === 0 && n > 1 && quedan === 1) || (i === n - 2 && n > 2 && quedan === 1)
      if (quedan < 1 || solo || (cabecera && i === 0 && quedan < n + 3)) abrir(seguir)
      const entrada = i === 0 ? sangria : 0
      const x = izquierda() + izq
      if (i === 0 && marca) hoja.items.push({ t: 'texto', x: x - medir('normal', marca, tam) - 5, y: yDe(fila), texto: marca, fuente: 'normal', tam, color: 'negro' })
      hoja.items.push(...dibujarRenglon(lineas[i], { x: x + entrada, y: yDe(fila), ancho: caja - izq - der - entrada, tam, medir, alinear, color: 'negro' }))
      fila++
    }
  }
  const aire = n => { if (fila) fila = Math.min(filas, fila + n) }

  function contenido(nodos, seguir) {
    let primero = true // el primer párrafo, y el que sigue a un espacio, van sin sangría
    const poner = (nodos, { izq = 0, der = 0, siempre = [], marca } = {}) => {
      for (const n of nodos ?? []) {
        const base = { izq, der, seguir }
        if (n.type === 'paragraph' || n.type === 'codeBlock') {
          const palabras = palabrasDe(n.content, { limpiar, siempre })
          if (!palabras.some(p => p !== '\n')) { if (!primero) aire(1); primero = true; continue }
          const alinear = ['center', 'right'].includes(n.attrs?.textAlign) ? n.attrs.textAlign : 'parejo'
          const sangria = primero || marca || izq || alinear !== 'parejo' ? 0 : SANGRIA
          renglones(enRenglones(palabras, { ancho: caja - izq - der, sangria, medir, cortar }), { ...base, sangria, alinear, marca })
          marca = null; primero = false
        } else if (n.type === 'heading') {
          const palabras = palabrasDe(n.content, { limpiar, siempre: ['bold'] })
          if (!palabras.length) continue
          aire(1)
          renglones(enRenglones(palabras, { ancho: caja, tam: 12.5, medir }), { seguir, tam: 12.5, alinear: n.attrs?.textAlign ?? 'left', cabecera: true })
          primero = true
        } else if (n.type === 'bulletList' || n.type === 'orderedList') {
          ;(n.content ?? []).forEach((li, i) => poner(li.content, { izq: izq + 20, der, siempre, marca: n.type === 'bulletList' ? '•' : `${(n.attrs?.start ?? 1) + i}.` }))
          primero = true
        } else if (n.type === 'blockquote') {
          aire(1); poner(n.content, { izq: izq + 18, der: der + 18, siempre: [...siempre, 'italic'] }); aire(1); primero = true
        } else if (n.type === 'horizontalRule') {
          if (fila >= filas - 2) abrir(seguir)
          aire(1); hoja.items.push({ t: 'texto', x: izquierda() + (caja - medir('normal', '* * *', TAM)) / 2, y: yDe(fila), texto: '* * *', fuente: 'normal', tam: TAM, color: 'negro' }); fila += 2; primero = true
        }
      }
    }
    poner(nodos)
  }

  // --- Las primeras hojas
  abrir(); suelto(titulo, { tam: 15, y: alto * 0.33 })
  abrir()
  abrir()
  let y = suelto(titulo, { fuente: 'negrita', tam: 28, y: alto * 0.3 })
  if (limpio(datos.subtitulo)) y = suelto(limpio(datos.subtitulo), { fuente: 'italica', tam: 14, y: y + 4 })
  if (limpio(datos.autoria)) suelto(limpio(datos.autoria), { tam: 14, y: Math.max(y + 40, alto * 0.72) })
  abrir()
  const legales = [`© ${anio}${limpio(datos.autoria) ? `, ${limpio(datos.autoria)}` : ''}`, 'Todos los derechos reservados.', limpio(datos.isbn) && `ISBN ${limpio(datos.isbn).replace(/^isbn:?\s*/i, '')}`].filter(Boolean)
  legales.forEach((t, i) => suelto(t, { tam: 9, y: alto - ABAJO - (legales.length - 1 - i) * 12, alinear: 'left' }))
  if (limpio(datos.dedicatoria)) {
    abrir()
    let yd = alto * 0.3
    for (const p of limpiar(datos.dedicatoria).trim().split('\n')) yd = suelto(p, { fuente: 'italica', tam: 12, y: yd, alinear: 'right', paso: 17 }) + (p.trim() ? 0 : 17)
    aImpar()
  }

  // --- El índice: se reserva el lugar y se completa al final, cuando se sabe en qué hoja cae cada cosa.
  const entradas = capitulos.flatMap((c, i) => {
    const ct = limpio(c.titulo)
    return [{ nivel: 1, texto: `${i + 1}. ${ct}`, clave: `${i}` }, ...c.docs.map((d, j) => ({ nivel: 2, texto: limpio(d.titulo), clave: `${i}.${j}` })).filter(e => e.texto && e.texto.toLocaleLowerCase('es') !== ct.toLocaleLowerCase('es'))]
  })
  abrir(); suelto('Índice', { fuente: 'negrita', tam: 20, y: yDe(3), alinear: 'left' }); fila = 6
  const renglonesIndice = entradas.flatMap(e => {
    const izq = e.nivel === 1 ? 0 : 14, fuente = e.nivel === 1 ? 'negrita' : 'normal'
    const lineas = enRenglones(palabrasDe([{ type: 'text', text: e.texto }], { siempre: e.nivel === 1 ? ['bold'] : [] }), { ancho: caja - izq - 34, medir })
    if (e.nivel === 1) { if (filas - fila < lineas.length + 2) abrir(); else if (fila > 6) fila++ }
    return lineas.map((r, k) => {
      if (fila >= filas) abrir()
      const x = izquierda() + izq, yr = yDe(fila++)
      hoja.items.push(...dibujarRenglon(r, { x, y: yr, ancho: caja, tam: TAM, medir, alinear: 'left', color: 'negro' }))
      return k === lineas.length - 1 ? { clave: e.clave, hoja, y: yr, x: x + r.usado, derecha: x - izq + caja, fuente } : null
    }).filter(Boolean)
  })
  aImpar()

  // --- Los capítulos, siempre en hoja impar
  const paginas = {}, indice = []
  capitulos.forEach((c, i) => {
    const ct = limpio(c.titulo)
    aImpar(); abrir({ numero: true })
    paginas[i] = hojas.length; indice.push({ titulo: ct, pagina: hojas.length })
    const seguir = { numero: true, cabeza: ct }
    suelto(`Capítulo ${i + 1}`, { fuente: 'italica', tam: 13, y: yDe(4), alinear: 'left' })
    const abajo = suelto(ct, { fuente: 'negrita', tam: 24, y: yDe(6), alinear: 'left', paso: RENGLON * 2 })
    fila = Math.round((abajo - ARRIBA - TAM) / RENGLON) + 1
    c.docs.forEach((d, j) => {
      const dt = limpio(d.titulo)
      if (j) aire(2)
      if (dt && dt.toLocaleLowerCase('es') !== ct.toLocaleLowerCase('es')) {
        renglones(enRenglones(palabrasDe([{ type: 'text', text: dt }], { siempre: ['bold'] }), { ancho: caja, tam: 14, medir }), { tam: 14, alinear: 'left', cabecera: true, seguir })
        paginas[`${i}.${j}`] = hojas.length
        fila++
      }
      contenido(d.contenido?.content, seguir)
    })
  })
  while (hojas.length % 4) hojas.push({ items: [] }) // la imprenta dobla pliegos: el total va de a cuatro

  for (const r of renglonesIndice) {
    const n = String(paginas[r.clave]), xn = r.derecha - medir(r.fuente, n, TAM), punto = medir('normal', '.', TAM) + 2.5
    for (let x = xn - 6 - punto; x > r.x + 5; x -= punto) r.hoja.items.push({ t: 'texto', x, y: r.y, texto: '.', fuente: 'normal', tam: TAM, color: 'negro' })
    r.hoja.items.push({ t: 'texto', x: xn, y: r.y, texto: n, fuente: r.fuente, tam: TAM, color: 'negro' })
  }
  hojas.forEach((h, i) => {
    if (!h.numero) return
    const impar = i % 2 === 0, x = impar ? ADENTRO : AFUERA
    const centrado = (texto, fuente, tam, y) => h.items.push({ t: 'texto', x: x + (caja - medir(fuente, texto, tam)) / 2, y, texto, fuente, tam, color: 'negro' })
    centrado(String(i + 1), 'normal', 10, alto - mm(11))
    if (h.cabeza) {
      let cabeza = impar ? h.cabeza : titulo
      if (medir('italica', cabeza, 9) > caja) { while (medir('italica', cabeza + '…', 9) > caja) cabeza = cabeza.slice(0, -1); cabeza = cabeza.trimEnd() + '…' }
      centrado(cabeza, 'italica', 9, mm(12))
    }
  })
  return { hojas, indice, ancho, alto }
}

export const lomoCalculado = paginas => Math.max(1, Math.round(paginas / 2 * HOJA_MM * 10) / 10)

// La tapa abierta: contratapa, lomo y tapa en una sola hoja, con el sobrante para el corte.
export function componerTapa({ datos, paginas, medir, limpiar = t => t }) {
  const f = formatoDe(datos.formato), lomo = mm(Number(datos.lomo_mm) || lomoCalculado(paginas)), s = mm(SANGRADO_TAPA)
  const w = mm(f.ancho), alto = mm(f.alto) + 2 * s, ancho = 2 * w + lomo + 2 * s
  const frente = s + w + lomo, margen = mm(15), util = w - 2 * margen
  const items = [
    { t: 'rect', x: 0, y: 0, ancho, alto, color: 'celeste' },
    { t: 'circulo', x: frente + w - mm(18), y: s + mm(26), r: mm(24), color: 'sol' },
    { t: 'circulo', x: frente + w * 0.68, y: alto + mm(6), r: mm(44), color: 'coral' },
  ]
  // En un lomo de menos de 6 mm el título no se lee, y una franja de otro color se nota torcida al doblar.
  const conLomo = lomo >= mm(6)
  if (conLomo) items.push({ t: 'rect', x: s + w, y: 0, ancho: lomo, alto, color: 'negro' })
  const bloque = (texto, { fuente, tam, x, y, paso }) => {
    for (const r of enRenglones(palabrasDe([{ type: 'text', text: texto }]), { ancho: util, tam, medir: (_, t, z) => medir(fuente, t, z) })) {
      let cx = x
      for (const p of r.palabras) { const t = p.map(z => z.texto).join(''); items.push({ t: 'texto', x: cx, y, texto: t, fuente, tam, color: 'negro' }); cx += medir(fuente, t + ' ', tam) }
      y += paso
    }
    return y
  }
  const limpio = t => limpiar(t ?? '').replace(/\s+/g, ' ').trim()
  const titulo = limpio(datos.titulo) || 'Mi libro'
  let tam = 46
  const entra = z => titulo.split(' ').every(p => medir('titulo', p, z) <= util) && enRenglones(palabrasDe([{ type: 'text', text: titulo }]), { ancho: util, tam: z, medir: (_, t, q) => medir('titulo', t, q) }).length <= 4
  while (tam > 14 && !entra(tam)) tam -= 2
  let y = bloque(titulo, { fuente: 'titulo', tam, x: frente + margen, y: s + mm(68), paso: tam * 1.05 })
  if (limpio(datos.subtitulo)) y = bloque(limpio(datos.subtitulo), { fuente: 'italica', tam: 16, x: frente + margen, y: y + 2, paso: 20 })
  if (limpio(datos.autoria)) bloque(limpio(datos.autoria), { fuente: 'negrita', tam: 17, x: frente + margen, y: y + 20, paso: 21 })
  let yc = s + mm(30)
  for (const p of limpiar(datos.contratapa ?? '').trim().split('\n')) yc = bloque(p, { fuente: 'normal', tam: 12.5, x: s + margen, y: yc, paso: 17 }) + (p.trim() ? 5 : 8)
  if (conLomo) {
    const t = [titulo, limpio(datos.autoria)].filter(Boolean).join('  ·  ')
    let z = Math.min(13, lomo * 0.5)
    while (z > 5 && medir('titulo', t, z) > alto - mm(40)) z -= 0.5
    items.push({ t: 'texto', x: s + w + lomo / 2 - z * 0.34, y: s + mm(15), texto: t, fuente: 'titulo', tam: z, color: 'blanco', giro: true })
  }
  return { items, ancho, alto, sangrado: s, lomo, frente }
}
