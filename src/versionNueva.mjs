// Cada publicación cambia el nombre del archivo principal (assets/index-XXXX.js): comparándolo con el que tiene abierto
// la ventana se sabe si quedó vieja.
export const paquete = texto => texto?.match(/assets\/index-[\w-]+\.js/)?.[0] ?? null

export function hayVersionNueva(abierta, html) {
  const publicada = paquete(html)
  return Boolean(paquete(abierta) && publicada && publicada !== paquete(abierta))
}
