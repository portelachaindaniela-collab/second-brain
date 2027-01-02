import { useEffect, useState } from 'react'
import { contornoIsla } from '../mapaHoy.mjs'
import Mascota from '../Mascota.jsx'
import './HoyMapa.css'
import './Mar.css'

// Las piezas del mar que comparten Hoy, Mail y Calendario, Eventos y los proyectos.
const CAPAS = [['agua-1', 1.5], ['agua-2', 1.27], ['arena', 1.06], ['pasto-1', 0.86], ['pasto-2', 0.62], ['pasto-3', 0.38]]
const ARBOLES = [[-0.45, -0.05], [-0.28, 0.2], [0.35, 0.18], [0.5, -0.06], [0.16, 0.3], [-0.12, -0.3]]
// Olas y reflejos repartidos siempre igual.
const MAR = Array.from({ length: 90 }, (_, i) => [(i * 0.7548) % 1, (i * 0.5698 + 0.13) % 1, i % 3])

// Cada mapa define su luz con un nombre propio: las pantallas ocultas siguen en la página y se la taparían.
export function Luz({ id }) {
  return <defs><radialGradient id={id}><stop offset="0" stopColor="#ffd98a" stopOpacity=".55" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient></defs>
}

export function Olas({ ancho, alto, cuantas = 90 }) {
  return MAR.slice(0, cuantas).map(([a, b, tipo], i) => tipo
    ? <circle key={i} className="mar-reflejo" cx={a * ancho} cy={b * alto} r={tipo === 1 ? 1 : 1.6} />
    : <path key={i} className="mar-ola" d={`M${a * (ancho - 30)} ${b * alto}q7-7 14 0t14 0`} />)
}

export function Isla({ x, y, r, forma, bandera, color, luz }) {
  const e = r / 60
  return <g>
    {CAPAS.map(([capa, k]) => <path key={capa} className={`isla-${capa}`} d={contornoIsla(x, y, r * k, forma)} />)}
    {luz && <circle cx={x + 24 * e} cy={y - 38 * e} r={95 * e} fill={`url(#${luz})`} />}
    {ARBOLES.map(([dx, dy]) => <path key={dx} className="isla-arbol" d={`M${x + dx * r} ${y + dy * r}v-9m-7 3l7-12 7 12z`} />)}
    {(bandera || color) && <g transform={`translate(${x} ${y}) scale(${e})`}>
      <path className="isla-mastil" d="M0 2v-50" />
      <path className={`isla-bandera bandera-${bandera}`} style={color ? { fill: color } : undefined} d="M1-48q14-7 24 0t22 0v22q-12 6-22 0t-24 0z" />
    </g>}
  </g>
}

export function Bote({ style }) {
  return <div className="mapa-bote" style={style} aria-hidden="true">
    <Mascota />
    <svg viewBox="0 0 140 62"><path className="bote-casco" d="M18 6q52 22 104 0l-14 30q-38 14-76 0z" /><path className="bote-agua" d="M2 50q12-9 23 0t23 0t23 0t23 0t23 0t21 0" /></svg>
  </div>
}

// El día en un cuadradito de color: número y, abajo, el día de la semana o el mes.
export function FichaFecha({ iso, abajo = 'semana', color = 0 }) {
  const d = new Date(iso), opcion = abajo === 'mes' ? { month: 'short' } : { weekday: 'short' }
  return <span className={`ficha ficha-${color % 5}`}><b>{d.getDate()}</b>{d.toLocaleDateString('es-AR', opcion).replace('.', '')}</span>
}

export function FichaLetra({ texto }) {
  const letra = [...(texto || '?')].find(c => /[\p{L}\p{N}]/u.test(c)) ?? '?'
  return <span className={`ficha ficha-${(letra.codePointAt(0) + (texto?.length ?? 0)) % 5}`} aria-hidden="true"><b>{letra.toUpperCase()}</b></span>
}

export function useAngosto(consultaTexto = '(max-width: 600px)') {
  const [angosto, setAngosto] = useState(() => window.matchMedia(consultaTexto).matches)
  useEffect(() => {
    const consulta = window.matchMedia(consultaTexto)
    const cambio = e => setAngosto(e.matches)
    consulta.addEventListener('change', cambio)
    return () => consulta.removeEventListener('change', cambio)
  }, [consultaTexto])
  return angosto
}
