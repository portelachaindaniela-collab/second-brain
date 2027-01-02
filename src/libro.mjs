// El libro de Escribir: capítulos con sus escritos en orden, y los sueltos aparte. Sin red ni React.

// lugares: { [docId]: { capitulo_id, orden } }. Un lugar de un capítulo que ya no está cuenta como suelto.
export function armarLibro(docs, capitulos, lugares) {
  const orden = d => lugares[d.id]?.orden ?? 0
  const lista = [...capitulos].sort((a, b) => a.orden - b.orden || a.created_at.localeCompare(b.created_at))
    .map(c => ({ ...c, docs: docs.filter(d => lugares[d.id]?.capitulo_id === c.id).sort((a, b) => orden(a) - orden(b)) }))
  const ubicados = new Set(lista.flatMap(c => c.docs.map(d => d.id)))
  return { capitulos: lista, sueltos: docs.filter(d => !ubicados.has(d.id)) }
}

// La lista con un elemento corrido un lugar (-1 sube, 1 baja); null si no se puede mover.
export function correr(lista, id, hacia) {
  const i = lista.findIndex(x => x.id === id), j = i + hacia
  if (i < 0 || j < 0 || j >= lista.length) return null
  const nueva = [...lista]
  ;[nueva[i], nueva[j]] = [nueva[j], nueva[i]]
  return nueva
}

export const alFinal = docs => Math.max(0, ...docs.map(d => d.orden ?? 0)) + 1

// El texto de un escrito guardado (JSON del editor), sin formato.
export function textoDe(nodo) {
  if (!nodo) return ''
  if (nodo.type === 'text') return nodo.text ?? ''
  if (nodo.type === 'hardBreak') return '\n'
  const partes = (nodo.content ?? []).map(textoDe)
  return nodo.content?.[0]?.type === 'text' || nodo.content?.[0]?.type === 'hardBreak' ? partes.join('') : partes.join('\n')
}

export const mismoTitulo = (a, b) => a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es')

const escapar = t => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// El libro entero en un archivo para leer o imprimir. aHtml(doc) → el contenido ya convertido por el editor.
export function htmlDelLibro(titulo, capitulos, aHtml) {
  const indice = capitulos.map((c, i) => `<li><a href="#c${i + 1}">${escapar(c.titulo)}</a></li>`).join('')
  const cuerpo = capitulos.map((c, i) => `<section id="c${i + 1}"><p class="n">Capítulo ${i + 1}</p><h1>${escapar(c.titulo)}</h1>${c.docs.map(d => `<h2>${escapar(d.title || 'Sin título')}</h2>${aHtml(d)}`).join('')}</section>`).join('')
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${escapar(titulo)}</title><style>body{max-width:700px;margin:48px auto;padding:0 24px;font:18px/1.7 Georgia,serif}header{min-height:60vh}header h1{font-size:3em}section{break-before:page;margin-top:96px}.n{margin:0;color:#666}a{color:inherit}</style><header><h1>${escapar(titulo)}</h1><ol>${indice}</ol></header>${cuerpo}</html>`
}
