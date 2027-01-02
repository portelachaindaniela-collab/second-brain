// El corrector de Escribir: parte el texto en tandas para la IA y convierte lo que vuelve en cambios chicos, palabra por
// palabra, para mostrarlos y aplicarlos de a uno. Sin red ni React.
export const MAX_TANDA = 2400

// parrafos: [{ pos, texto }]. Un párrafo muy largo se parte después de un punto o, si no hay, de un espacio.
export function armarTandas(parrafos, max = MAX_TANDA) {
  const trozos = []
  for (const { pos, texto } of parrafos) {
    let desde = 0
    while (desde < texto.length) {
      let hasta = texto.length
      if (hasta - desde > max) {
        const parte = texto.slice(desde, desde + max)
        const corte = Math.max(parte.lastIndexOf('. '), parte.lastIndexOf('\n')) + 1 || parte.lastIndexOf(' ') + 1 || max
        hasta = desde + corte
      }
      const trozo = texto.slice(desde, hasta)
      if (/\p{L}/u.test(trozo)) trozos.push({ pos: pos + desde, texto: trozo })
      desde = hasta
    }
  }
  const tandas = []
  let letras = Infinity
  for (const t of trozos) {
    if (letras + t.texto.length > max) { tandas.push([]); letras = 0 }
    tandas[tandas.length - 1].push(t); letras += t.texto.length
  }
  return tandas
}

const partir = t => t.match(/\s+|\S+/g) ?? []
const soloLetras = t => t.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    fila = nueva
  }
  return fila[b.length]
}

// Una corrección deja las mismas palabras. Si la IA cambió una palabra por otra, agregó o sacó algo, no se ofrece.
export function esCorreccion(antes, despues) {
  const a = soloLetras(antes), b = soloLetras(despues)
  if (!antes.trim() || !despues.trim() || a.length > 400) return a === b && !!antes && !!despues
  return distancia(a, b) <= Math.max(1, Math.floor(a.length * 0.25))
}

// Cambios entre dos versiones de un párrafo: [{ desde, hasta, antes, despues, partes: [{ desde, hasta, despues }] }].
// Las palabras cambiadas seguidas van juntas; las partes dicen cada reemplazo, así el resto conserva su formato.
export function diferencias(antes, corregido) {
  // Los espacios de las puntas son del documento, no de la IA.
  const despues = antes.match(/^\s*/)[0] + corregido.trim() + (antes.trim() ? antes.match(/\s*$/)[0] : '')
  const a = partir(antes), b = partir(despues)
  const largo = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) largo[i][j] = a[i] === b[j] ? largo[i + 1][j + 1] + 1 : Math.max(largo[i + 1][j], largo[i][j + 1])

  // Tramos iguales y distintos, en orden.
  const tramos = []
  const sumar = (igual, x, y) => {
    const ultimo = tramos[tramos.length - 1]
    if (ultimo?.igual === igual) { ultimo.a += x; ultimo.b += y } else tramos.push({ igual, a: x, b: y })
  }
  let i = 0, j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { sumar(true, a[i], b[j]); i++; j++ }
    else if (j >= b.length || (i < a.length && largo[i + 1][j] >= largo[i][j + 1])) sumar(false, a[i++], '')
    else sumar(false, '', b[j++])
  }

  const cambios = []
  let pos = 0, abierto = null
  const cerrar = () => { if (abierto) cambios.push(abierto); abierto = null }
  for (const t of tramos) {
    if (t.igual && t.a.trim()) cerrar()
    else if (t.igual) { if (abierto) { abierto.antes += t.a; abierto.despues += t.b } }
    else {
      abierto ??= { desde: pos, antes: '', despues: '', partes: [] }
      abierto.partes.push({ desde: pos, hasta: pos + t.a.length, despues: t.b })
      abierto.antes += t.a; abierto.despues += t.b
    }
    pos += t.a.length
  }
  cerrar()
  return cambios.map(c => {
    // Un espacio igual al final quedó pegado: no es parte del cambio.
    const fin = c.partes[c.partes.length - 1].hasta
    const sobra = c.desde + c.antes.length - fin
    return { ...c, hasta: fin, antes: c.antes.slice(0, c.antes.length - sobra), despues: c.despues.slice(0, c.despues.length - sobra) }
  }).filter(c => esCorreccion(c.antes, c.despues) && !c.partes.some(p => `${antes.slice(p.desde, p.hasta)}${p.despues}`.includes('\n')))
}
