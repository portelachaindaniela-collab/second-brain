// Diseñador de UP: pide a la Edge Function up-disenador los carruseles y reels pendientes, renderiza las placas con
// Playwright (PNG) y arma los reels en video MP4 vertical con ffmpeg. Lo corre .github/workflows/up-disenador.yml.
//   node scripts/up-disenador/disenar.mjs                                     (en la Action: renderiza y sube)
//   UP_DISENADOR_SECRETO=... node scripts/up-disenador/disenar.mjs           (lo mismo, a mano)
//   node scripts/up-disenador/disenar.mjs --prueba ejemplo.json carpeta/     (solo renderiza, sin red)
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { ANCHO, ALTO, htmlCarrusel, ANCHO_REEL, ALTO_REEL, htmlReel, duracionEscena } from './plantilla.mjs'
import { htmlCarruselPDG } from './plantilla-pdg.mjs'

const FUNCION = 'https://itultpcdafpxpgtblgfb.supabase.co/functions/v1/up-disenador'
const APIKEY = 'sb_publishable_jK_ebdVy29E9sKQA4sd3Qw_X4YJJ4Qu'

// En la Action se identifica con un token OIDC de GitHub (uno nuevo por llamada, duran pocos minutos);
// a mano, con el secreto de Vault.
async function cabeceras() {
  const base = { apikey: APIKEY, 'Content-Type': 'application/json' }
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: pedido, UP_DISENADOR_SECRETO: secreto } = process.env
  if (url && pedido) {
    const r = await fetch(`${url}&audience=up-disenador`, { headers: { Authorization: `bearer ${pedido}` } })
    if (!r.ok) throw new Error(`GitHub no dio el token OIDC (HTTP ${r.status}).`)
    return { ...base, 'x-github-oidc': (await r.json()).value }
  }
  if (secreto) return { ...base, 'x-trabajador-secreto': secreto }
  throw new Error('Sin credenciales: corré esto desde la Action o con UP_DISENADOR_SECRETO.')
}

async function renderizar(navegador, pieza, firma) {
  const pagina = await navegador.newPage({ viewport: { width: ANCHO, height: ALTO } })
  // El carrusel semanal de PDG lleva la identidad de Point Data Global; el resto, el estilo diario de UP.
  const armar = pieza.estilo === 'pdg' ? htmlCarruselPDG : htmlCarrusel
  await pagina.setContent(armar({ antetitulo: pieza.antetitulo, placas: pieza.placas, firma }), { waitUntil: 'networkidle' })
  await pagina.waitForSelector('body[data-listo="1"]')
  const pngs = []
  for (const placa of await pagina.$$('.placa')) pngs.push(await placa.screenshot({ type: 'png' }))
  await pagina.close()
  return pngs
}

// Reel: una imagen por escena y ffmpeg las une con fundidos en un MP4 vertical (H.264, sin audio).
async function renderizarReel(navegador, pieza, firma) {
  const pagina = await navegador.newPage({ viewport: { width: ANCHO_REEL, height: ALTO_REEL } })
  await pagina.setContent(htmlReel({ antetitulo: pieza.antetitulo, escenas: pieza.escenas, firma }), { waitUntil: 'networkidle' })
  await pagina.waitForSelector('body[data-listo="1"]')
  const carpeta = mkdtempSync(join(tmpdir(), 'reel-'))
  try {
    const cuadros = await pagina.$$('.escena')
    const args = ['-y', '-loglevel', 'error']
    const filtros = []
    for (let i = 0; i < cuadros.length; i++) {
      const png = join(carpeta, `${i}.png`)
      writeFileSync(png, await cuadros[i].screenshot({ type: 'png' }))
      const d = duracionEscena(pieza.escenas[i]?.texto ?? '')
      args.push('-loop', '1', '-t', String(d), '-i', png)
      filtros.push(`[${i}:v]scale=${ANCHO_REEL}:${ALTO_REEL},setsar=1,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=${(d - 0.4).toFixed(2)}:d=0.4[v${i}]`)
    }
    const salida = join(carpeta, 'reel.mp4')
    args.push('-filter_complex', `${filtros.join(';')};${cuadros.map((_, i) => `[v${i}]`).join('')}concat=n=${cuadros.length}:v=1:a=0[v]`,
      '-map', '[v]', '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', salida)
    execFileSync('ffmpeg', args, { stdio: 'inherit' })
    return readFileSync(salida)
  } finally {
    await pagina.close()
    rmSync(carpeta, { recursive: true, force: true })
  }
}

const navegador = await chromium.launch()
try {
  if (process.argv[2] === '--prueba') {
    const { firma, piezas } = JSON.parse(readFileSync(process.argv[3], 'utf8'))
    const carpeta = process.argv[4] || '.'
    mkdirSync(carpeta, { recursive: true })
    for (const p of piezas) {
      if (p.tipo === 'reel') writeFileSync(`${carpeta}/${p.id}.mp4`, await renderizarReel(navegador, p, firma))
      else (await renderizar(navegador, p, firma)).forEach((png, i) => writeFileSync(`${carpeta}/${p.id}-${i + 1}.png`, png))
    }
  } else {
    const r = await fetch(FUNCION, { headers: await cabeceras() })
    const pendientes = await r.json()
    if (!r.ok) throw new Error(pendientes.error || `up-disenador respondió HTTP ${r.status}.`)
    console.log(`${pendientes.piezas.length} pieza(s) para armar.`)
    let fallas = 0
    for (const p of pendientes.piezas) {
      let cuerpo
      try {
        cuerpo = p.tipo === 'reel'
          ? { id: p.id, texto: p.texto, video: (await renderizarReel(navegador, p, pendientes.firma)).toString('base64') }
          : { id: p.id, texto: p.texto, placas: (await renderizar(navegador, p, pendientes.firma)).map(b => b.toString('base64')) }
      } catch (e) { fallas++; console.error(`${p.fecha}: no se pudo armar (${e.message})`); continue }
      const s = await fetch(FUNCION, { method: 'POST', headers: await cabeceras(), body: JSON.stringify(cuerpo) })
      const res = await s.json()
      if (s.status === 409) console.log(`${p.fecha}: ${res.motivo}`)
      else if (!s.ok) { fallas++; console.error(`${p.fecha}: ${res.error || `HTTP ${s.status}`}`) }
      else console.log(`${p.fecha}: ${p.tipo === 'reel' ? 'video subido' : `${res.assets.length} placas subidas`}.`)
    }
    if (fallas) process.exitCode = 1
  }
} finally {
  await navegador.close()
}
