import { useEffect, useState } from 'react'
import { hora } from '../supabase.js'
import { caminoRuta, contornoIsla, paradasDelDia, posicionBote } from '../mapaHoy.mjs'
import { corridasPorHora, diaCorto } from '../hoyGraficos.mjs'
import Mascota from '../Mascota.jsx'
import './HoyMapa.css'

// Dónde va cada isla: [x, y, radio, forma] en el mapa ancho y en el del celular.
const ISLAS = [
  { id: 'postulaciones', nombre: 'Postulaciones', ancho: [180, 180, 82, 3], angosto: [92, 82, 44, 3], bandera: 'coral' },
  { id: 'proyecto', nombre: 'Proyectos', ancho: [465, 150, 68, 8], angosto: [298, 72, 42, 8], bandera: 'sol' },
  { id: 'eventos', nombre: 'Eventos', ancho: [740, 195, 74, 15], angosto: [92, 315, 43, 15], bandera: 'coral' },
  { id: 'cursos', nombre: 'Cursos', ancho: [140, 490, 64, 21], angosto: [298, 300, 42, 21], bandera: 'blanca' },
  { id: 'metricas', nombre: 'Métricas', ancho: [415, 575, 60, 33], angosto: [92, 478, 40, 33], bandera: 'blanca' },
  { id: 'aprendizaje', nombre: 'Aprendizaje', ancho: [700, 525, 78, 41], angosto: [298, 462, 43, 41], bandera: 'sol' },
]
const CAPAS = [['agua-1', 1.5], ['agua-2', 1.27], ['arena', 1.06], ['pasto-1', 0.86], ['pasto-2', 0.62], ['pasto-3', 0.38]]
const ARBOLES = [[-0.45, -0.05], [-0.28, 0.2], [0.35, 0.18], [0.5, -0.06], [0.16, 0.3], [-0.12, -0.3]]
// Olas y reflejos repartidos siempre igual.
const MAR = Array.from({ length: 90 }, (_, i) => [(i * 0.7548) % 1, (i * 0.5698 + 0.13) % 1, i % 3])

function Isla({ x, y, r, forma, bandera }) {
  const e = r / 60
  return <g>
    {CAPAS.map(([capa, k]) => <path key={capa} className={`isla-${capa}`} d={contornoIsla(x, y, r * k, forma)} />)}
    <circle cx={x + 24 * e} cy={y - 38 * e} r={95 * e} fill="url(#hoy-luz)" />
    {ARBOLES.map(([dx, dy]) => <path key={dx} className="isla-arbol" d={`M${x + dx * r} ${y + dy * r}v-9m-7 3l7-12 7 12z`} />)}
    <g transform={`translate(${x} ${y}) scale(${e})`}>
      <path className="isla-mastil" d="M0 2v-50" />
      <path className={`isla-bandera bandera-${bandera}`} d="M1-48q14-7 24 0t22 0v22q-12 6-22 0t-24 0z" />
    </g>
  </g>
}

function useAngosto() {
  const [angosto, setAngosto] = useState(() => window.matchMedia('(max-width: 600px)').matches)
  useEffect(() => {
    const consulta = window.matchMedia('(max-width: 600px)')
    const cambio = e => setAngosto(e.matches)
    consulta.addEventListener('change', cambio)
    return () => consulta.removeEventListener('change', cambio)
  }, [])
  return angosto
}

// El día como un mapa: una isla por parte de BS67 y el bote que recorre los eventos de hoy.
// En el celular la ruta no entra: se ven las islas, y los eventos van en la bitácora.
export function Mapa({ titulo, frase, eventos, ahora, notas, abrirIsla, abrirCalendario }) {
  const angosto = useAngosto()
  const [ancho, alto] = angosto ? [390, 580] : [924, 690]
  const paradas = angosto ? [] : paradasDelDia(eventos, ahora)
  const bote = angosto ? { x: 195, y: 222 } : posicionBote(paradas)
  const en = (x, y) => ({ left: `${(x / ancho) * 100}%`, top: `${(y / alto) * 100}%` })
  return <section className="hoy-mapa">
    <header><h1>{titulo}</h1><p>{frase}</p></header>
    <div className="mapa-lienzo" style={{ aspectRatio: `${ancho} / ${alto}` }}>
      <svg viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true">
        <defs><radialGradient id="hoy-luz"><stop offset="0" stopColor="#ffd98a" stopOpacity=".55" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient></defs>
        {MAR.slice(0, angosto ? 40 : 90).map(([a, b, tipo], i) => tipo
          ? <circle key={i} className="mar-reflejo" cx={a * ancho} cy={b * alto} r={tipo === 1 ? 1 : 1.6} />
          : <path key={i} className="mar-ola" d={`M${a * (ancho - 30)} ${b * alto}q7-7 14 0t14 0`} />)}
        {ISLAS.map(i => { const [x, y, r, forma] = angosto ? i.angosto : i.ancho; return <Isla key={i.id} x={x} y={y} r={r} forma={forma} bandera={i.bandera} /> })}
        {paradas.length > 0 && <path className="mapa-ruta" d={caminoRuta()} />}
        {paradas.map(p => <circle key={p.evento.id} className={`mapa-parada parada-${p.momento}`} cx={p.x} cy={p.y} r="12" />)}
        <circle cx={bote.x} cy={bote.y - 25} r="120" fill="url(#hoy-luz)" />
      </svg>
      <div className="mapa-bote" style={{ ...en(bote.x, bote.y + 14), width: `${(angosto ? 84 : 92) / ancho * 100}%` }} aria-hidden="true">
        <Mascota />
        <svg viewBox="0 0 140 62"><path className="bote-casco" d="M18 6q52 22 104 0l-14 30q-38 14-76 0z" /><path className="bote-agua" d="M2 50q12-9 23 0t23 0t23 0t23 0t23 0t21 0" /></svg>
      </div>
      {ISLAS.map(i => {
        const [x, y, r] = angosto ? i.angosto : i.ancho
        return <button key={i.id} className="mapa-cartel" style={en(x, y + r * 0.72 + 4)} onClick={() => abrirIsla(i.id)}>
          <b>{i.nombre}</b>{notas[i.id] && <span>{notas[i.id]}</span>}
        </button>
      })}
      {paradas.map(p => <button key={p.evento.id} className={`mapa-evento parada-${p.momento}`} style={en(p.x, p.y + 20)} title={p.evento.title} onClick={abrirCalendario}>
        <b>{hora(p.evento.starts_at)}</b><span>{p.evento.title}</span>
      </button>)}
    </div>
  </section>
}

function Apartado({ titulo, accion, vacio, children }) {
  const hay = Array.isArray(children) ? children.length > 0 : !!children
  return <section>
    <div className="bitacora-titulo"><h2>{titulo}</h2>{accion}</div>
    {hay ? children : <p className="bitacora-vacio">{vacio}</p>}
  </section>
}

export function Bitacora({ cargando, hoy, tareas, mails, proximos, proyectos, ahora, colorDe, abrirProyecto, abrirMail, abrirBandeja, abrirCalendario }) {
  const vacio = texto => cargando ? 'Cargando…' : texto
  return <aside className="hoy-bitacora">
    <Apartado titulo="Hoy" vacio={vacio('Nada agendado.')} accion={<button className="bitacora-ver" onClick={abrirCalendario}>Ver calendario</button>}>
      {hoy.map(e => <button key={e.id} className={`bitacora-fila${!e.all_day && Date.parse(e.ends_at || e.starts_at) < ahora ? ' ya-paso' : ''}`} onClick={abrirCalendario}>
        <b>{e.title}</b><span className="bitacora-dato">{e.all_day ? 'todo el día' : hora(e.starts_at)}</span>
      </button>)}
    </Apartado>
    <Apartado titulo="Para hacer" vacio={vacio('No hay tareas pendientes.')}>
      {tareas.map(t => <button key={t.id} className="bitacora-fila" disabled={!t.project_id} onClick={() => abrirProyecto(t.project_id)}>
        <b>{t.title}</b><small>{proyectos.find(p => p.id === t.project_id)?.name ?? 'Sin proyecto'}</small>
      </button>)}
    </Apartado>
    <Apartado titulo="Botellas al mar" vacio={vacio('No tenés mails sin leer.')} accion={<button className="bitacora-ver" onClick={abrirBandeja}>Ver mails</button>}>
      {mails.map(m => <button key={m.id} className="bitacora-fila" disabled={!m.gmail_id} onClick={() => abrirMail(m.gmail_id)}>
        <b>{m.from_name || m.from_addr || 'Desconocido'}</b><small>{m.subject || '(sin asunto)'}</small>
      </button>)}
    </Apartado>
    <Apartado titulo="Próximos puertos" vacio={vacio('Nada en los próximos 7 días.')}>
      {proximos.map(e => <button key={e.id} className="bitacora-fila" onClick={abrirCalendario}>
        <b>{e.title}</b><small>{e.all_day ? 'Todo el día' : hora(e.starts_at)}</small>
        <span className="bitacora-dato" style={{ '--c': colorDe(e.project_id) }}>{diaCorto(Date.parse(e.starts_at))}</span>
      </button>)}
    </Apartado>
  </aside>
}

// Un tripulante por trabajador, con sus corridas de las últimas 24 horas.
export function Tripulacion({ trabajadores, corridas, ahora, abrir }) {
  const filas = trabajadores.map(t => {
    const horas = corridasPorHora(corridas.filter(c => c.trabajador === t.clave), ahora)
    return { ...t, horas, ok: horas.reduce((s, h) => s + h.ok, 0), error: horas.reduce((s, h) => s + h.error, 0) }
  })
  const fallas = filas.reduce((s, f) => s + f.error, 0)
  return <section className="hoy-tripulacion">
    <div className="bitacora-titulo"><h2>La tripulación</h2><span>{fallas ? `${fallas} ${fallas === 1 ? 'falla' : 'fallas'} en las últimas 24 horas` : 'Últimas 24 horas, sin fallas'}</span></div>
    <div className="tripulantes">
      {filas.map(f => {
        const max = Math.max(1, ...f.horas.map(h => h.ok + h.error))
        return <button key={f.clave} className="tripulante" style={{ '--id': `var(--id-${f.color}, var(--accent))` }} onClick={abrir}>
          <span className="tripulante-quien">
            <svg viewBox="0 0 40 40" aria-hidden="true"><rect className="cabeza" x="5" y="15" width="30" height="21" rx="8" /><rect className="visor" x="9" y="19" width="22" height="11" rx="5" /><path className="ojos" d="M15.5 24.5h.01M24.5 24.5h.01" /><path className="gorro" d="M2 15h36M10 14q2-10 10-10t10 10z" /></svg>
            <span><b>{f.nombre}</b><small>{f.error ? `${f.error} ${f.error === 1 ? 'falla' : 'fallas'}` : f.ok ? `${f.ok} ${f.ok === 1 ? 'vez' : 'veces'}` : f.activo ? 'sin correr' : 'en pausa'}</small></span>
          </span>
          <span className="tripulante-horas" aria-hidden="true">{f.horas.map(h => <i key={h.inicio} className={h.error ? 'mal' : undefined} style={{ height: `${Math.max(h.ok + h.error ? 25 : 8, ((h.ok + h.error) / max) * 100)}%` }} />)}</span>
        </button>
      })}
    </div>
  </section>
}
