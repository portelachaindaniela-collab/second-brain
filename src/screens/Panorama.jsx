import { useMemo } from 'react'
import { colorIdentidad } from '../tablero.mjs'
import { horaAR } from '../trabajadores.mjs'
import { nombreCorto, proximas, duracionCorta, puntosDeLinea } from '../panorama.mjs'
import { Bloques, Bloque } from '../estructura.jsx'
import { Actividad } from './TableroTrabajadores.jsx'
import './Panorama.css'

const n = v => Number(v ?? 0).toLocaleString('es-AR')

// Línea chica para cifras y filas. relleno: el área bajo la línea, tenue.
export function Linea({ valores, color, ancho = 120, alto = 18, relleno = false }) {
  const puntos = puntosDeLinea(valores, ancho, alto)
  if (!puntos) return <svg className="pano-linea" width={ancho} height={alto} aria-hidden="true" />
  const ultimo = puntos.split(' ').at(-1).split(',')
  return <svg className="pano-linea" viewBox={`0 0 ${ancho} ${alto}`} width={ancho} height={alto} aria-hidden="true" preserveAspectRatio="none">
    {relleno && <path d={`M0,${alto} L${puntos.replaceAll(' ', ' L')} L${ancho},${alto} Z`} style={{ fill: color }} opacity=".15" />}
    <polyline points={puntos} fill="none" style={{ stroke: color }} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    <circle cx={ultimo[0]} cy={ultimo[1]} r="2.2" style={{ fill: color }} />
  </svg>
}

export function Barra({ valor, maximo, color, raiz = false }) {
  const p = maximo > 0 ? (raiz ? Math.sqrt(valor / maximo) : valor / maximo) * 100 : 0
  return <div className="pano-barra"><div style={{ width: `${valor > 0 ? Math.max(p, 1.5) : 0}%`, background: color }} /></div>
}

// ---------- Paneles: uno por pregunta, cada uno un gráfico ----------
function Duraciones({ trabajadores, resumenes }) {
  return trabajadores.map(t => {
    const r = resumenes[t.clave] ?? {}
    return <div key={t.clave} className="pano-fila">
      <span className="pano-quien"><i style={{ background: colorIdentidad(t.color) }} />{nombreCorto(t.nombre)}</span>
      <Linea valores={r.duraciones ?? []} color={colorIdentidad(t.color)} ancho={160} alto={16} />
      <span className="pano-num">{duracionCorta(r.duracionPromedio)}</span>
    </div>
  })
}

function QueTrajo({ trabajadores, resumenes }) {
  const maximo = Math.max(1, ...trabajadores.map(t => resumenes[t.clave]?.resultados ?? 0))
  return [...trabajadores].sort((a, b) => (resumenes[b.clave]?.resultados ?? 0) - (resumenes[a.clave]?.resultados ?? 0)).map(t => <div key={t.clave} className="pano-fila">
    <span className="pano-quien"><i style={{ background: colorIdentidad(t.color) }} />{nombreCorto(t.nombre)}</span>
    <Barra valor={resumenes[t.clave]?.resultados ?? 0} maximo={maximo} color={colorIdentidad(t.color)} raiz />
    <span className="pano-num">{n(resumenes[t.clave]?.resultados)}</span>
  </div>)
}

function ProximaHora({ trabajadores, ahora }) {
  const minuto = Math.floor(ahora / 60_000)
  const lista = useMemo(() => proximas(trabajadores, minuto * 60_000), [trabajadores, minuto])
  const ancho = 400, desde = minuto * 60_000
  const xDe = t => 10 + ((t - desde) / 3_600_000) * (ancho - 20)
  return <svg className="pano-hora" viewBox={`0 0 ${ancho} 120`} role="img" aria-label={`${lista.length} corridas en la próxima hora`}>
    <text x="10" y="16" className="pano-tenue">{lista.length} corridas en la próxima hora</text>
    <line x1="10" x2={ancho - 10} y1="62" y2="62" className="pano-eje" />
    {[0, 15, 30, 45, 60].map(m => <g key={m}>
      <line x1={10 + (m / 60) * (ancho - 20)} x2={10 + (m / 60) * (ancho - 20)} y1="58" y2="66" className="pano-eje" />
      <text x={10 + (m / 60) * (ancho - 20)} y="84" textAnchor={m === 0 ? 'start' : m === 60 ? 'end' : 'middle'} className="pano-tenue">{m === 0 ? 'ahora' : horaAR(desde + m * 60_000)}</text>
    </g>)}
    {lista.map((p, i) => <g key={`${p.clave}-${p.cuando}`}>
      <title>{`${p.nombre} · ${horaAR(p.cuando)}`}</title>
      <line x1={xDe(p.cuando)} x2={xDe(p.cuando)} y1="62" y2={i % 2 ? 92 : 32} style={{ stroke: colorIdentidad(p.color) }} />
      <circle cx={xDe(p.cuando)} cy="62" r="4.5" style={{ fill: colorIdentidad(p.color) }} />
    </g>)}
  </svg>
}

function SaludPorTrabajador({ trabajadores, resumenes, salud, alertas }) {
  const d = salud?.datos
  return <>
    {trabajadores.map(t => {
      const r = resumenes[t.clave] ?? {}
      return <div key={t.clave} className="pano-fila pano-fila-baja">
        <span className="pano-quien"><i style={{ background: colorIdentidad(t.color) }} />{nombreCorto(t.nombre)}</span>
        <Barra valor={r.ok ?? 0} maximo={Math.max(1, r.corridas ?? 0)} color={colorIdentidad(t.color)} />
        <span className={`pano-num${r.error ? ' txt-error' : ''}`}>{r.ok ?? 0}/{r.corridas ?? 0}</span>
      </div>
    })}
    <p className="pano-sistema">
      {salud?.error ? <span className="txt-error">supabase no responde</span> : <>supabase {salud?.ms != null ? `${salud.ms} ms` : '…'}</>}
      {d && <> · pg_cron {d.jobs_activos}/{d.jobs_total}{d.fallos_cron_24h ? <span className="txt-error"> · {d.fallos_cron_24h} fallos</span> : ''}</>}
      {alertas.length > 0 && <span className="txt-corriendo"> · {alertas.length} {alertas.length === 1 ? 'alerta' : 'alertas'}</span>}
    </p>
  </>
}

const nota = texto => <span className="bloque-nota">{texto}</span>

// La cabina: informes a la izquierda, el sistema (children) al centro y lo que falla a la derecha, sin scroll.
// Debajo quedan los paneles que no preguntan por hoy sino por el ritmo.
export function PanelesPanorama({ trabajadores, corridasPor, resumenes, ahora, salud, alertas, children }) {
  const fallas = alertas.length
  return <>
    <div className="cabina">
      <div className="cabina-lado cabina-informes" aria-label="Informes">
        <div className="cabina-rollo">
          <p className="cabina-rotulo">informes</p>
          <Bloques>
            <Bloque titulo="Qué trajo cada uno" accion={nota('resultados 24 h')}><QueTrajo trabajadores={trabajadores} resumenes={resumenes} /></Bloque>
          </Bloques>
        </div>
      </div>
      <div className="cabina-centro">{children}</div>
      <div className="cabina-lado cabina-errores" aria-label="Errores">
        <div className="cabina-rollo">
          <p className={`cabina-rotulo${fallas ? ' is-alerta' : ''}`}>errores{fallas > 0 && <b>{fallas}</b>}</p>
          <Bloques>
            <Bloque titulo="Salud" accion={nota('corridas ok, 24 h')}><SaludPorTrabajador trabajadores={trabajadores} resumenes={resumenes} salud={salud} alertas={alertas} /></Bloque>
            <Bloque titulo="La próxima hora" accion={nota('qué corre y cuándo')}><ProximaHora trabajadores={trabajadores} ahora={ahora} /></Bloque>
          </Bloques>
        </div>
      </div>
    </div>
    <Bloques disposicion="tres">
      <Bloque titulo="Actividad por hora" accion={nota('corridas 24 h')}><Actividad compacto trabajadores={trabajadores} corridasPor={corridasPor} ahora={ahora} /></Bloque>
      <Bloque titulo="Duración, últimas 40" accion={nota('por trabajador')}><Duraciones trabajadores={trabajadores} resumenes={resumenes} /></Bloque>
      <Bloque titulo="La regla" accion={nota('una por capa')}>
        <div className="pano-regla"><div><small>los trabajadores</small><b>escriben</b></div><div><small>María</small><b className="c2">consolida</b></div><div><small>BS67</small><b className="c3">comunica</b></div></div>
      </Bloque>
    </Bloques>
  </>
}
