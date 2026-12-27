// Plantilla de las placas del carrusel semanal de Point Data Global (1080x1350), con la identidad de PDG: fondo
// oscuro, degradado violeta-rosa-naranja, Bricolage Grotesque para títulos y números y Manrope para textos.
// Las placas salen del mismo texto que las del estilo diario («Placa 1. Título\nTexto»). Además entiende dos tipos
// de renglones que son el pan de cada lunes:
//   - posiciones o goleadoras: «1. Racing Club 38» (puesto, nombre, número)
//   - resultados: «Racing Club 2-0 Lanús»
import { readFileSync } from 'node:fs'
import { ANCHO, ALTO, esCifra } from './plantilla.mjs'

const FUENTES = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Manrope:wght@500;600;700&display=block'
const LOGO = `data:image/png;base64,${readFileSync(new URL('./pdg-logo.png', import.meta.url)).toString('base64')}`

const escapar = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const conCifras = s => escapar(s).replace(/[+\-−]?\d[\d.,]*(\s?%)?/g, m => `<b class="num">${m}</b>`)

// Un renglón de tabla: puesto, nombre y valor («1. Racing Club 38», «2° San Lorenzo — 35 pts»).
const RENGLON_TABLA = /^(\d{1,2})\s*[.°º)-]?\s+(.+?)\s*[—–:-]?\s+([+\-−]?\d[\d.,]*)\s*(pts|puntos|goles|g|%)?$/i
// Un resultado: «Racing Club 2-0 Lanús» o «Racing 2 – 0 Lanús».
const RENGLON_RESULTADO = /^(.+?)\s+(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+(.+)$/

export function leerRenglones(texto) {
  const lineas = String(texto ?? '').split('\n').map(l => l.trim().replace(/^[-•·]\s+/, '')).filter(Boolean)
  if (lineas.length >= 2 && lineas.every(l => RENGLON_TABLA.test(l))) {
    return { tipo: 'tabla', filas: lineas.map(l => { const m = l.match(RENGLON_TABLA); return { puesto: m[1], nombre: m[2], valor: m[3], unidad: m[4] || '' } }) }
  }
  if (lineas.length >= 1 && lineas.every(l => RENGLON_RESULTADO.test(l))) {
    return { tipo: 'resultados', filas: lineas.map(l => { const m = l.match(RENGLON_RESULTADO); return { local: m[1], gl: m[2], gv: m[3], visitante: m[4] } }) }
  }
  return { tipo: 'texto', lineas }
}

function cuerpo(texto) {
  const r = leerRenglones(texto)
  if (r.tipo === 'tabla') {
    return `<ol class="tabla">${r.filas.map((f, i) => `<li class="${i === 0 ? 'primero' : ''}"><span class="pos">${escapar(f.puesto)}</span><span class="nom">${escapar(f.nombre)}</span><span class="val">${escapar(f.valor)}${f.unidad ? `<small>${escapar(f.unidad)}</small>` : ''}</span></li>`).join('')}</ol>`
  }
  if (r.tipo === 'resultados') {
    return `<ul class="resultados">${r.filas.map(f => `<li><span class="eq loc">${escapar(f.local)}</span><span class="score">${escapar(f.gl)}<i>–</i>${escapar(f.gv)}</span><span class="eq vis">${escapar(f.visitante)}</span></li>`).join('')}</ul>`
  }
  return r.lineas.map(l => `<p>${conCifras(l)}</p>`).join('')
}

function placa({ titulo, texto }, i, total, antetitulo, firma) {
  const cab = `<div class="cab"><div class="marca"><img src="${LOGO}" alt=""><span>point<b>data</b>global</span></div>${antetitulo ? `<span class="tema">${escapar(antetitulo)}</span>` : ''}</div>`
  const puntos = Array.from({ length: total }, (_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')
  const pie = `<div class="pie"><span>${escapar(firma)} · pointdataglobal.netlify.app</span><span class="puntos">${puntos}</span></div>`
  let contenido
  if (i === 0) contenido = `<div class="volanta">Esta semana en el fútbol femenino</div><h1 class="ajustar" data-max="1.2">${escapar(titulo)}</h1>${texto ? `<div class="bajada ajustar" data-max="1.25">${escapar(texto)}</div>` : ''}`
  else if (esCifra(titulo)) contenido = `<div class="cifra">${escapar(titulo)}</div>${texto ? `<div class="cifra-t ajustar" data-max="1.4">${cuerpo(texto)}</div>` : ''}`
  // Las tablas y los resultados crecen menos: con letra muy grande los nombres largos no entran.
  else contenido = `${titulo ? `<h2 class="ajustar" data-max="1.25">${escapar(titulo)}</h2>` : ''}${texto ? `<div class="texto ajustar" data-max="${leerRenglones(texto).tipo === 'texto' ? 1.35 : 1.1}">${cuerpo(texto)}</div>` : ''}`
  const clase = i === 0 ? ' portada' : esCifra(titulo) ? ' centrado' : ''
  return `<section class="placa${i === 0 ? ' es-portada' : ''}">${cab}<div class="contenido${clase}">${contenido}</div>${pie}</section>`
}

export function htmlCarruselPDG({ antetitulo, placas, firma }) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><link rel="stylesheet" href="${FUENTES}"><style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#000}
.placa{position:relative;width:${ANCHO}px;height:${ALTO}px;background:#0D0D1A;color:#F4F3FF;padding:80px 88px 72px;display:flex;flex-direction:column;overflow:hidden;font-family:'Manrope',sans-serif}
.placa::before{content:'';position:absolute;left:0;right:0;top:0;height:12px;background:linear-gradient(90deg,#6D3BFF,#FF2D7A,#FF8A00)}
.placa.es-portada::after{content:'';position:absolute;width:900px;height:900px;right:-420px;bottom:-460px;border-radius:50%;background:radial-gradient(circle,rgba(109,59,255,.45),rgba(255,45,122,.18) 45%,transparent 70%)}
.cab{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:24px}
.marca{display:flex;align-items:center;gap:16px;font:800 34px/1 'Bricolage Grotesque',sans-serif;letter-spacing:-.02em}
.marca img{height:58px;width:auto}
.marca b{background:linear-gradient(135deg,#6D3BFF,#FF2D7A,#FF8A00);-webkit-background-clip:text;background-clip:text;color:transparent}
.tema{max-width:520px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:12px 22px;border:2px solid #2C2C52;border-radius:999px;font:700 22px/1 'Manrope',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#C9C7E4}
.contenido{position:relative;z-index:1;flex:1;min-height:0;overflow:hidden;padding:64px 0 36px;display:flex;flex-direction:column}
.portada{justify-content:flex-end;padding-bottom:70px}
.volanta{font:700 26px/1.2 'Manrope',sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#FF8A00;margin-bottom:28px}
h1{font:800 112px/1 'Bricolage Grotesque',sans-serif;letter-spacing:-.035em}
.bajada{font:500 40px/1.38 'Manrope',sans-serif;color:#B9B7D6;margin-top:36px}
h2{font:800 76px/1.04 'Bricolage Grotesque',sans-serif;letter-spacing:-.03em;margin-bottom:44px}
.texto{font:500 42px/1.42 'Manrope',sans-serif;color:#E2E1F5}
.texto p+p,.cifra-t p+p{margin-top:24px}
.num{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;color:#FF8A00}
.cifra{font:800 300px/.9 'Bricolage Grotesque',sans-serif;letter-spacing:-.05em;background:linear-gradient(135deg,#6D3BFF,#FF2D7A 55%,#FF8A00);-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:10px}
.cifra-t{font:500 46px/1.35 'Manrope',sans-serif;margin-top:30px;max-width:860px;color:#E2E1F5}
.centrado{justify-content:center;padding-bottom:100px}
.tabla{list-style:none;display:flex;flex-direction:column;gap:14px}
.tabla li{display:flex;align-items:center;gap:28px;padding:20px 28px;background:#181830;border-radius:18px}
.tabla li.primero{background:linear-gradient(135deg,rgba(109,59,255,.55),rgba(255,45,122,.4))}
.pos{width:1.6em;font:800 1em/1 'Bricolage Grotesque',sans-serif;color:#9B99B8}
.primero .pos{color:#fff}
.nom{flex:1;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.val{font:800 1.15em/1 'Bricolage Grotesque',sans-serif;color:#FF8A00}
.primero .val{color:#fff}
.val small{font:600 .5em/1 'Manrope',sans-serif;margin-left:8px;color:#9B99B8;text-transform:uppercase;letter-spacing:.06em}
.resultados{list-style:none;display:flex;flex-direction:column;gap:14px}
.resultados li{display:grid;grid-template-columns:minmax(0,1fr) 170px minmax(0,1fr);align-items:center;gap:24px;padding:22px 28px;background:#181830;border-radius:18px;font-weight:700}
.eq{line-height:1.12;overflow-wrap:anywhere}
.loc{text-align:right}
.score{text-align:center;font:800 1.2em/1 'Bricolage Grotesque',sans-serif;padding:10px 20px;border-radius:12px;background:#0D0D1A;color:#fff;letter-spacing:-.02em}
.score i{font-style:normal;color:#FF2D7A;margin:0 10px}
.pie{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;padding-top:26px;border-top:2px solid #20203E;color:#9B99B8;font:600 26px/1 'Manrope',sans-serif;letter-spacing:.02em}
.puntos{display:flex;gap:10px}
.puntos i{width:12px;height:12px;border-radius:50%;background:#2C2C52}
.puntos i.on{width:36px;border-radius:6px;background:linear-gradient(90deg,#6D3BFF,#FF2D7A,#FF8A00)}
</style></head><body>${placas.map((p, i) => placa(p, i, placas.length, antetitulo, firma)).join('')}
<script>
document.fonts.ready.then(() => {
  for (const c of document.querySelectorAll('.contenido')) {
    const partes = [...c.querySelectorAll('.ajustar')].map(el => ({ el, base: parseFloat(getComputedStyle(el).fontSize), max: parseFloat(el.dataset.max || '1') }))
    const escalar = f => partes.forEach(p => { p.el.style.fontSize = (p.base * Math.min(f, p.max)) + 'px' })
    const entra = () => c.scrollHeight <= c.clientHeight
    let f = 1
    while (entra() && partes.some(p => f < p.max)) { f *= 1.04; escalar(f) }
    for (let n = 0; n < 60 && !entra(); n++) { f *= 0.96; escalar(f) }
  }
  document.body.dataset.listo = '1'
})
</script></body></html>`
}
