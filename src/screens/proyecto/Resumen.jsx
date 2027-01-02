import { useEffect, useState } from 'react'
import { supabase, fechaCorta, fechaHora } from '../../supabase.js'
import { Bloque } from '../../estructura.jsx'
import { paradasDelProyecto, diasQuieta } from '../../mapaProyecto.mjs'
import { Bote, FichaFecha, FichaLetra, Isla, Luz, Olas } from '../Mar.jsx'

// El proyecto como una isla: cada carpa es una tarea y la bandera, la meta. Dónde va cada carpa, de la orilla a la cima.
const CARPAS = [[225, 415], [345, 350], [240, 285], [350, 215]]
const META = [285, 125]

function MapaProyecto({ tareas }) {
  const hechas = tareas.filter(t => t.done).length, faltan = tareas.length - hechas
  const paradas = paradasDelProyecto(tareas)
  const puntos = [...paradas.map((_, i) => CARPAS[i]), META]
  const en = ([x, y]) => ({ left: `${x / 600 * 100}%`, top: `${y / 560 * 100}%` })
  return <section className="hoy-mapa proyecto-mapa">
    <div className="mapa-lienzo" style={{ aspectRatio: '600 / 560' }}>
      <svg viewBox="0 0 600 560" aria-hidden="true">
        <Luz id="proyecto-luz" /><Olas ancho={600} alto={560} cuantas={60} />
        <Isla x={300} y={275} r={195} forma={8} />
        <circle cx={META[0]} cy={META[1] - 20} r="130" fill="url(#proyecto-luz)" />
        {paradas.length > 0 && <path className="mapa-ruta" d={`M${puntos.map(p => p.join(' ')).join('L')}`} />}
        {paradas.map((t, i) => <path key={t.id} className={`carpa${t.done ? ' hecha' : ''}`} transform={`translate(${CARPAS[i].join(' ')})`} d="M-24 8L0-28 24 8zM-7 8L0-10 7 8z" fillRule="evenodd" />)}
        <g transform={`translate(${META.join(' ')}) scale(1.4)`}><path className="isla-mastil" d="M0 2v-50" /><path className="isla-bandera bandera-sol" d="M1-48q14-7 24 0t22 0v22q-12 6-22 0t-24 0z" /></g>
      </svg>
      {!paradas.length && <Bote style={{ ...en([150, 480]), width: '15%' }} />}
      {paradas.map((t, i) => <span key={t.id} className={`mapa-cartel ${i % 2 ? 'a-derecha' : 'a-izquierda'}`} style={en([CARPAS[i][0] + (i % 2 ? 30 : -30), CARPAS[i][1] - 8])}><b>{t.title}</b><span>{t.done ? 'Hecha' : i === paradas.findIndex(x => !x.done) ? 'Lo que sigue' : 'Pendiente'}</span></span>)}
      <span className="mapa-cartel a-derecha" style={en([META[0] + 24, META[1] - 2])}><b>La meta</b><span>{!tareas.length ? 'Anotá la primera tarea' : faltan ? `${faltan === 1 ? 'Falta 1 tarea' : `Faltan ${faltan} tareas`}` : '¡Llegaste!'}</span></span>
    </div>
    {tareas.length > 0 && <div className="proyecto-avance">
      <p><strong>{!hechas ? 'Recién salís de la orilla' : !faltan ? 'Todo listo' : hechas / tareas.length < 0.5 ? 'Vas subiendo' : 'Ya pasaste la mitad de la subida'}</strong><b>{hechas} de {tareas.length}</b></p>
      <progress max={tareas.length} value={hechas} aria-label="Tareas hechas" />
    </div>}
  </section>
}

function Tareas({ proyecto, tareas, setTareas }) {
  const [nueva, setNueva] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const pendientes = tareas.filter(t => !t.done), hechas = tareas.filter(t => t.done)

  async function guardar(consulta, listo) {
    setOcupado(true); setError('')
    const { data, error: e } = await consulta.select('id,title,status,done,touched_at').single()
    setOcupado(false)
    if (e) { setError('No se pudo guardar. Probá de nuevo.'); return }
    listo(data)
  }
  // Igual que en Flujo: hecha es «Listo»; si se desmarca, vuelve a «En curso».
  const marcar = (t, done) => guardar(supabase.from('tasks').update({ done, status: done ? 'listo' : 'en_curso', touched_at: new Date().toISOString() }).eq('id', t.id),
    fila => setTareas(prev => prev.map(x => x.id === fila.id ? fila : x)))
  function anotar(e) {
    e.preventDefault()
    if (!nueva.trim() || ocupado) return
    guardar(supabase.from('tasks').insert({ title: nueva.trim(), project_id: proyecto.id, status: 'ideas', done: false }), fila => { setTareas(prev => [...prev, fila]); setNueva('') })
  }
  const fila = t => { const dias = diasQuieta(t); return <label key={t.id} className={`proyecto-tarea${t.done ? ' hecha' : ''}`}>
    <input type="checkbox" checked={t.done} disabled={ocupado} onChange={e => marcar(t, e.target.checked)} /><span>{t.title}</span>{!t.done && dias >= 3 && <small>quieta hace {dias} días</small>}
  </label> }

  return <Bloque titulo="Tareas" accion={<span className="bloque-nota">{pendientes.length === 1 ? '1 pendiente' : `${pendientes.length} pendientes`}</span>}>
    {!tareas.length && <p className="empty-state">Todavía no hay tareas.</p>}
    <div className="proyecto-tareas">{pendientes.map(fila)}{hechas.slice(-3).reverse().map(fila)}</div>
    {error && <p className="feedback-error" role="alert">{error}</p>}
    {nueva === null ? <button className="btn btn-primary" onClick={() => setNueva('')}>+ Nueva tarea</button>
      : <form className="action-row" onSubmit={anotar}><input autoFocus aria-label="Nueva tarea" placeholder="¿Qué hay que hacer?" value={nueva} onChange={e => setNueva(e.target.value)} /><button className="btn btn-primary" disabled={ocupado || !nueva.trim()}>Anotar</button><button type="button" className="btn" onClick={() => setNueva(null)}>Cerrar</button></form>}
  </Bloque>
}

export default function Resumen({ proyecto, irA }) {
  const [datos, setDatos] = useState(null)
  const [tareas, setTareas] = useState([])

  useEffect(() => {
    let vivo = true
    async function cargar() {
      const nowIso = new Date().toISOString()
      const [archivos, docs, lista, eventos] = await Promise.all([
        supabase.from('assets').select('id,name,created_at').eq('project_id', proyecto.id).order('created_at', { ascending: false }).limit(5),
        supabase.from('docs').select('id,title,updated_at').eq('project_id', proyecto.id).order('updated_at', { ascending: false }).limit(5),
        supabase.from('tasks').select('id,title,status,done,touched_at').eq('project_id', proyecto.id).order('touched_at', { ascending: true }),
        supabase.from('calendar_events').select('id,title,starts_at').eq('project_id', proyecto.id).gte('starts_at', nowIso).order('starts_at', { ascending: true }).limit(3),
      ])
      if (!vivo) return
      setTareas(lista.data || [])
      setDatos({ eventos: eventos.data || [], bodega: [
        ...(archivos.data || []).map(a => ({ id: a.id, nombre: a.name.split('/').pop(), fecha: a.created_at })),
        ...(docs.data || []).map(d => ({ id: d.id, nombre: d.title, fecha: d.updated_at })),
      ].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5) })
    }
    cargar()
    return () => { vivo = false }
  }, [proyecto.id])

  if (!datos) return <p className="empty-state">Cargando…</p>

  return <div className="proyecto-escena">
    <MapaProyecto tareas={tareas} />
    <div className="proyecto-lado">
      <Tareas proyecto={proyecto} tareas={tareas} setTareas={setTareas} />
      <Bloque titulo="En la bodega" accion={<button className="btn btn-sm" onClick={() => irA('archivosydocs')}>Ver todo</button>}>
        {!datos.bodega.length && <p className="empty-state">Sin archivos ni notas todavía.</p>}
        {datos.bodega.map(a => <button className="proyecto-fila" key={a.id} onClick={() => irA('archivosydocs')}><FichaLetra texto={a.nombre} /><span>{a.nombre}</span><small>{fechaCorta(a.fecha)}</small></button>)}
      </Bloque>
      <Bloque titulo="Lo próximo" accion={<button className="btn btn-sm" onClick={() => irA('mailcal')}>Ver calendario</button>}>
        {!datos.eventos.length && <p className="empty-state">Sin eventos próximos.</p>}
        {datos.eventos.map((e, i) => <button className="proyecto-fila" key={e.id} onClick={() => irA('mailcal')}><FichaFecha iso={e.starts_at} abajo="mes" color={i} /><span>{e.title}</span><small>{fechaHora(e.starts_at)}</small></button>)}
      </Bloque>
    </div>
  </div>
}
