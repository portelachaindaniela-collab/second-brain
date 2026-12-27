// Diseñador de UP: qué carruseles hay que armar y con qué placas.
// Las placas se leen del texto de la pieza (no de contenido) para que lo que la dueña edite en Hoy o en el
// Revisor sea lo que sale en las imágenes. El formato es el que escribe armarPieza en up-pipeline:
//   Placa 1. Título\nTexto\n\nPlaca 2. ...\n\nCaption:\n...

export const FIRMA = '@danielachain'
export const BUCKET = 'up-assets'
export const MAX_PLACAS = 10

// La GitHub Action se identifica con su token OIDC (firmado por GitHub): no hace falta guardar ningún secreto en el repo.
// Solo vale el workflow del diseñador corriendo desde master de este repo.
export const OIDC = {
  emisor: 'https://token.actions.githubusercontent.com',
  audiencia: 'up-disenador',
  repositorio: 'portelachaindaniela-collab/second-brain',
  workflow: 'portelachaindaniela-collab/second-brain/.github/workflows/up-disenador.yml@refs/heads/master',
}

export function oidcValido(claims) {
  return claims?.repository === OIDC.repositorio && claims?.workflow_ref === OIDC.workflow
}

export function placasDeTexto(texto) {
  const [cuerpo, ...resto] = String(texto ?? '').split(/^Caption:[ \t]*$/m)
  const caption = resto.join('').trim()
  const placas = []
  for (const bloque of cuerpo.split(/^(?=Placa\s+\d+\.)/m)) {
    const m = bloque.match(/^Placa\s+\d+\.[ \t]*(.*)\n?([\s\S]*)$/)
    if (!m) continue
    const placa = { titulo: m[1].trim(), texto: m[2].trim() }
    if (placa.titulo || placa.texto) placas.push(placa)
  }
  return { placas, caption }
}

// Las escenas de un reel, con el formato que escribe armarPieza: «Escena 1. Texto», abajo «(Fondo: …)» y al final «Caption:».
export const MAX_ESCENAS = 8
export function escenasDeTexto(texto) {
  const [cuerpo, ...resto] = String(texto ?? '').split(/^Caption:[ \t]*$/m)
  const caption = resto.join('').trim()
  const escenas = []
  for (const bloque of cuerpo.split(/^(?=Escena\s+\d+\.)/m)) {
    const m = bloque.match(/^Escena\s+\d+\.[ \t]*([\s\S]*)$/)
    if (!m) continue
    const fondo = m[1].match(/^\(Fondo:\s*(.*?)\)\s*$/m)?.[1]?.trim() ?? ''
    const texto = m[1].replace(/^\(Fondo:.*$/m, '').trim()
    if (texto) escenas.push({ texto, fondo })
  }
  return { escenas, caption }
}

// Lo que el Diseñador arma de Instagram: las placas del carrusel o el video del reel.
export const FORMATOS_DISENO = ['carrusel', 'reel']

// Una pieza para armar: Instagram, carrusel o reel, con texto, sin publicar y con lo armado viejo (o sin armar).
export function necesitaDiseno(pieza) {
  return pieza.red === 'instagram' && FORMATOS_DISENO.includes(pieza.contenido?.formato) && Boolean(pieza.texto)
    && pieza.estado !== 'publicado' && pieza.assets_texto !== pieza.texto
}

// Ruta dentro del bucket a partir de la URL pública, para borrar las placas reemplazadas.
export function rutaDeAsset(url) {
  const marca = `/storage/v1/object/public/${BUCKET}/`
  const i = String(url).indexOf(marca)
  return i === -1 ? null : decodeURIComponent(String(url).slice(i + marca.length))
}

// El carrusel semanal de Point Data Global va con la identidad de PDG: se reconoce por el tema del día en el calendario.
const ES_PDG = /\bPDG\b|point\s*data\s*global/i
export function estiloDeDia(dia) {
  return [dia?.tema_semana, dia?.tema_dia, dia?.tema_instagram].some(t => ES_PDG.test(String(t ?? ''))) ? 'pdg' : 'diario'
}
