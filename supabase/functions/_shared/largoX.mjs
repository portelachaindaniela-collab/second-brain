// El largo de un posteo como lo cuenta X: cada link vale 23, sin importar cuánto mida, y los caracteres fuera del
// alfabeto latino (los tres puntos en un solo signo, por ejemplo) valen 2.
export const MAX_X = 280
const LINK = /https?:\/\/[^\s]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|ar|app|org|net|io|dev|ai|co|me|tv|be|ly)(?![\w-])(?:\/[^\s]*)?/gi
const PESO_1 = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]]

export function largoX(texto) {
  const sinLinks = String(texto ?? '').replace(LINK, l => 'x'.repeat(23) + (l.match(/[.,;:!?)»”"]+$/)?.[0] ?? ''))
  return [...sinLinks].reduce((n, c) => n + (PESO_1.some(([a, b]) => c.codePointAt(0) >= a && c.codePointAt(0) <= b) ? 1 : 2), 0)
}
