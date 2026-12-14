import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { progreso } from '../../supabase/functions/maria-directora/logic.mjs'
import './MisionesMaria.css'

// Las misiones de María, en gráfico: un anillo con el avance, las etapas como tramos y cada tarea como un punto con el
// agente que la tiene. La que está trabajando late. Se actualiza sola mientras haya una misión en curso.
const ESTADO = { planificando: 'Armando el plan', trabajando: 'Trabajando', cerrando: 'Escribiendo el documento final', terminada: 'Terminada', pausada: 'Pausada', error: 'Trabada' }
const ACTIVAS = ['planificando', 'trabajando', 'cerrando']

export async function llamarMaria(body) {
  const { data, error } = await supabase.functions.invoke('maria-directora', { body })
  let r = data
  if (error?.context) { try { r = await error.context.json() } catch { /* queda el error genérico */ } }
  if (error || r?.error) throw new Error(r?.error || 'María no pudo tomar el pedido.')
  return r
}

function Anillo({ pct, estado }) {
  const r = 26, largo = 2 * Math.PI * r
  return <svg className={`mm-anillo e-${estado}`} viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r={r} className="mm-anillo-fondo" />
    <circle cx="32" cy="32" r={r} className="mm-anillo-valor" strokeDasharray={largo} strokeDashoffset={largo * (1 - pct / 100)} />
    <text x="32" y="36" textAnchor="middle">{pct}%</text>
  </svg>
}

function Mision({ m, nombres, alCambiar, abrirCorreo }) {
  const p = progreso(m)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const nombre = id => m.plan?.nombres?.[id] ?? nombres[id] ?? String(id).split(':').pop()
  async function accion(a) {
    setOcupado(true); setAviso('')
    try { await llamarMaria({ mision_id: m.id, accion: a }); alCambiar() } catch (e) { setAviso(e.message) }
    setOcupado(false)
  }
  return <article className={`mm-mision e-${m.estado}`}>
    <div className="mm-cab">
      <Anillo pct={p.pct} estado={m.estado} />
      <div className="mm-titulos">
        <strong>{m.titulo || m.plan?.titulo || 'Misión nueva'}</strong>
        <span className="mm-estado">{ESTADO[m.estado] ?? m.estado}{p.total ? ` · ${p.hechas} de ${p.total} tareas` : ''}</span>
        {p.actual && <span className="mm-ahora"><i /> {nombre(p.actual.agente)}: {p.actual.encargo}</span>}
        {m.estado === 'error' && m.error && <span className="mm-error">{m.error}</span>}
      </div>
      <div className="mm-acciones">
        {ACTIVAS.includes(m.estado) && <button className="btn btn-sm" disabled={ocupado} onClick={() => accion('avanzar')} title="No esperar a la próxima vuelta">Avanzar ahora</button>}
        {ACTIVAS.includes(m.estado) && <button className="btn btn-sm" disabled={ocupado} onClick={() => accion('pausar')}>Pausar</button>}
        {(m.estado === 'pausada' || m.estado === 'error') && <button className="btn btn-sm btn-primary" disabled={ocupado} onClick={() => accion('seguir')}>Seguir</button>}
        {abrirCorreo && <button className="btn btn-sm" onClick={() => abrirCorreo(m.id)}>Correos</button>}
      </div>
    </div>
    {p.etapas.length > 0 && <ol className="mm-etapas" style={{ '--n': p.etapas.length }}>
      {p.etapas.map((e, i) => <li key={i} className={`e-${e.estado}`}>
        <span className="mm-etapa-titulo">{i + 1}. {e.titulo}</span>
        <span className="mm-puntos">
          {(m.plan.tareas || []).filter(t => t.etapa === i).map(t => <span key={t.id}
            className={`mm-punto ${t.estado === 'hecha' ? 'hecha' : p.actual?.id === t.id ? 'actual' : t.intentos ? 'devuelta' : ''}`}
            title={`${nombre(t.agente)}: ${t.encargo}${t.estado === 'hecha' ? ' (hecha)' : t.intentos ? ' (María la devolvió para corregir)' : ''}`} />)}
        </span>
      </li>)}
    </ol>}
    {aviso && <p role="alert" className="feedback-error">{aviso}</p>}
  </article>
}

// Encargo nuevo: un objetivo grande para que María lo dirija.
export function NuevaMision({ alCrear }) {
  const [objetivo, setObjetivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  async function crear(e) {
    e.preventDefault()
    setOcupado(true); setAviso('')
    try { await llamarMaria({ objetivo }); setObjetivo(''); alCrear?.() } catch (err) { setAviso(err.message) }
    setOcupado(false)
  }
  return <form className="mm-nueva" onSubmit={crear}>
    <textarea rows={3} value={objetivo} onChange={e => setObjetivo(e.target.value)} aria-label="Objetivo de la misión"
      placeholder="Ej.: Quiero una estrategia 2027 para fútbol femenino y explotar mis redes. Que sirva para PDG y para UP." />
    <div className="mm-nueva-pie">
      <small>María arma el plan, reparte el trabajo entre el equipo, revisa cada entrega y te manda el documento por el Correo. Nada sale para afuera sin que lo apruebes.</small>
      <button className="btn btn-primary" disabled={ocupado || objetivo.trim().length < 10}>{ocupado ? 'Encargando…' : 'Encargarle a María'}</button>
    </div>
    {aviso && <p role="alert" className="feedback-error">{aviso}</p>}
  </form>
}

export default function MisionesMaria({ nombres = {}, abrirCorreo, conNueva = true, limite = 6 }) {
  const [misiones, setMisiones] = useState(null)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.from('maria_misiones').select('id,titulo,objetivo,estado,plan,error,creada,actualizada').order('creada', { ascending: false }).limit(limite)
    if (e) setError('No se pudieron leer las misiones: ' + e.message); else { setError(''); setMisiones(data) }
  }, [limite])
  useEffect(() => { cargar() }, [cargar])
  const enCurso = (misiones || []).some(m => ACTIVAS.includes(m.estado))
  useEffect(() => {
    if (!enCurso) return
    const t = setInterval(cargar, 20000)
    return () => clearInterval(t)
  }, [enCurso, cargar])

  return <div className="mm">
    {conNueva && <NuevaMision alCrear={cargar} />}
    {error && <p role="alert" className="feedback-error">{error}</p>}
    {misiones === null ? !error && <p className="tenue">Cargando…</p>
      : misiones.length === 0 ? <p className="tenue">María todavía no tiene misiones.</p>
        : misiones.map(m => <Mision key={m.id} m={m} nombres={nombres} alCambiar={cargar} abrirCorreo={abrirCorreo} />)}
  </div>
}
