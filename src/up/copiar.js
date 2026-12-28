// Copia en el momento, antes de que se abra otra ventana. navigator.clipboard termina después: si en el medio se abre el
// navegador, la app pierde el foco y la copia falla. Se copia solo texto, con sus renglones en blanco.
export function copiarYa(texto) {
  const antes = document.activeElement
  const caja = document.createElement('textarea')
  caja.value = texto
  caja.readOnly = true
  caja.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
  document.body.append(caja)
  caja.focus({ preventScroll: true })
  caja.setSelectionRange(0, texto.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch { /* cae al otro camino */ }
  caja.remove()
  antes?.focus?.({ preventScroll: true })
  return ok
}

export const copiar = async texto => { if (!copiarYa(texto)) await navigator.clipboard.writeText(texto) }

// Lo que se selecciona a mano sale como texto simple: con formato, LinkedIn junta todos los párrafos en uno.
export function copiarSimple(e) {
  if (e.target.closest?.('input, textarea, [contenteditable]')) return
  const texto = window.getSelection().toString()
  if (!texto) return
  e.clipboardData.setData('text/plain', texto)
  e.preventDefault()
}
