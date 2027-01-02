import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { ESTADOS_EVENTO, VEREDICTO_TEXTO, aInputLocal, desdeInputLocal, fechaEvento, fechaTarjeta, textoCalculo, esPasado, reglasMasNuevas, eventoParaCalendario, textoDescripcion, temasReglas, planesALaVista } from '../eventos.mjs'
import { horaAR } from '../trabajadores.mjs'
import { Bloque, Pie } from '../estructura.jsx'
import { Bote, FichaFecha, Isla, Luz, Olas, useAngosto } from './Mar.jsx'
import './Trabajadores.css'
import './Eventos.css'

const VACIO = { nombre: '', inicio: '', fin: '', lugar: '', direccion: '', url: '', tiene_entrada: false, precio: '', agenda: '' }
const FILTROS = [{ id: 'proximos', label: 'próximos' }, { id: 'pasados', label: 'pasados' }, { id: 'todos', label: 'todos' }]
const ENTRE = { proximos: 'entre los próximos', pasados: 'entre los pasados', todos: 'todavía' }
const etiquetaEstado = id => ESTADOS_EVENTO.find(e => e.id === id)?.label || id

function useReloj() {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 30_000)
    return () => clearInterval(reloj)
  }, [])
  return ahora
}

async function mensajeDeError(error, data) {
  if (data?.error) return data.error
  if (error?.context) { try { return (await error.context.json()).error || error.message } catch { /* queda el mensaje genérico */ } }
  return error?.message || 'error desconocido'
}

async function evaluarEvento(id) {
  const { data, error } = await supabase.functions.invoke('evaluar-evento', { body: { evento_id: id } })
  if (error || !data?.evento) throw new Error(await mensajeDeError(error, data))
  return data.evento
}

function FormEvento({ evento, cerrar, guardado, borrado }) {
  const [f, setF] = useState(() => evento ? {
    nombre: evento.nombre, inicio: aInputLocal(evento.inicio_at), fin: aInputLocal(evento.fin_at), lugar: evento.lugar || '',
    direccion: evento.direccion || '', url: evento.url || '', tiene_entrada: evento.tiene_entrada, precio: evento.precio || '', agenda: evento.agenda || '',
  } : VACIO)
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  const campo = k => e => setF(prev => ({ ...prev, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function guardar() {
    setMensaje('')
    const inicio = desdeInputLocal(f.inicio)
    const fin = desdeInputLocal(f.fin)
    if (!f.nombre.trim()) { setMensaje('falta el nombre.'); return }
    if (!inicio) { setMensaje('falta la fecha y hora de inicio.'); return }
    if (fin && fin < inicio) { setMensaje('el fin es anterior al inicio.'); return }
    const fila = {
      nombre: f.nombre.trim(), inicio_at: inicio, fin_at: fin, lugar: f.lugar.trim() || null, direccion: f.direccion.trim() || null,
      url: f.url.trim() || null, tiene_entrada: f.tiene_entrada, precio: f.tiene_entrada ? f.precio.trim() || null : null, agenda: f.agenda.trim() || null,
    }
    setOcupado(true)
    const consulta = evento ? supabase.from('eventos').update(fila).eq('id', evento.id) : supabase.from('eventos').insert(fila)
    const { data, error } = await consulta.select().single()
    setOcupado(false)
    if (error) { setMensaje('no se pudo guardar: ' + error.message); return }
    guardado(data)
  }

  async function borrar() {
    setOcupado(true)
    const { error } = await supabase.from('eventos').delete().eq('id', evento.id)
    setOcupado(false)
    if (error) { setMensaje('no se pudo borrar: ' + error.message); return }
    borrado(evento.id)
  }

  return <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && !ocupado && cerrar()}>
    <div className="modal consola-modal">
      <div className="modal-head">
        <h3>{evento ? `editar ${evento.nombre}` : 'nuevo evento'}</h3>
        <button className="close-x" disabled={ocupado} onClick={cerrar}>✕</button>
      </div>
      <div className="modal-body">
        <div className="field"><label>nombre</label><input value={f.nombre} onChange={campo('nombre')} autoFocus /></div>
        <div className="eventos-dos">
          <div className="field"><label>empieza</label><input type="datetime-local" value={f.inicio} onChange={campo('inicio')} /></div>
          <div className="field"><label>termina</label><input type="datetime-local" value={f.fin} onChange={campo('fin')} /></div>
        </div>
        <div className="eventos-dos">
          <div className="field"><label>lugar</label><input value={f.lugar} onChange={campo('lugar')} placeholder="La Rural" /></div>
          <div className="field"><label>dirección</label><input value={f.direccion} onChange={campo('direccion')} placeholder="Av. Sarmiento 2704, CABA" /></div>
        </div>
        <div className="field"><label>url</label><input value={f.url} onChange={campo('url')} placeholder="https://" /></div>
        <div className="eventos-dos">
          <label className="eventos-check"><input type="checkbox" checked={f.tiene_entrada} onChange={campo('tiene_entrada')} /> Tiene entrada</label>
          {f.tiene_entrada && <div className="field"><label>cuánto sale</label><input value={f.precio} onChange={campo('precio')} placeholder="$8000" /></div>}
        </div>
        <div className="field"><label>agenda (pegala como venga)</label>
          <textarea className="consola-parametros" rows={8} value={f.agenda} onChange={campo('agenda')} spellCheck={false} />
        </div>
        {mensaje && <p className="feedback-error" role="alert">{mensaje}</p>}
      </div>
      <div className="modal-foot">
        {evento && (confirmarBorrar
          ? <span className="eventos-borrar"><span className="txt-error">{evento.origen && evento.origen !== 'manual' ? `lo trajo el buscador (${evento.origen}): si lo borrás vuelve mañana, mejor «Descartar». ¿Borrar igual?` : '¿borrar?'}</span> <button className="btn btn-sm" disabled={ocupado} onClick={borrar}>Sí, borrar</button> <button className="btn btn-sm" disabled={ocupado} onClick={() => setConfirmarBorrar(false)}>No</button></span>
          : <button className="btn btn-sm eventos-borrar" disabled={ocupado} onClick={() => setConfirmarBorrar(true)}>Borrar</button>)}
        <button className="btn btn-sm" disabled={ocupado} onClick={cerrar}>Cancelar</button>
        <button className="btn btn-sm btn-primary" disabled={ocupado} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </div>
  </div>
}

function EditarReglas({ reglas, cerrar, guardado }) {
  const [texto, setTexto] = useState(reglas?.contenido || '')
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const cambiado = texto !== (reglas?.contenido || '')

  async function guardar() {
    if (!texto.trim()) { setMensaje('las reglas no pueden quedar vacías.'); return }
    setOcupado(true); setMensaje('')
    const { data: { user } } = await supabase.auth.getUser()
    const { data, error } = await supabase.from('reglas_personales').upsert({ owner_id: user.id, contenido: texto }).select().single()
    setOcupado(false)
    if (error) { setMensaje('no se pudo guardar: ' + error.message); return }
    guardado(data)
  }

  return <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && !ocupado && !cambiado && cerrar()}>
    <div className="modal consola-modal eventos-modal-ancho">
      <div className="modal-head">
        <h3>reglas-personales.md</h3>
        <button className="close-x" disabled={ocupado} onClick={cerrar}>✕</button>
      </div>
      <div className="modal-body">
        <p className="hint">Es el único criterio de la evaluación. Lo que guardes acá lo usa la próxima evaluación, sin tocar código.
          {reglas?.updated_at && <> Última edición: {new Date(reglas.updated_at).toLocaleString('es-AR')}.</>}</p>
        <textarea className="consola-parametros eventos-reglas" value={texto} onChange={e => setTexto(e.target.value)} spellCheck={false} />
        {mensaje && <p className="feedback-error" role="alert">{mensaje}</p>}
      </div>
      <div className="modal-foot">
        <button className="btn btn-sm" disabled={ocupado} onClick={cerrar}>{cambiado ? 'Descartar cambios' : 'Cerrar'}</button>
        <button className="btn btn-sm btn-primary" disabled={ocupado || !cambiado} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </div>
  </div>
}

// De qué trata: el resumen de la evaluación (con quién habla) o, si todavía no se evaluó, la descripción de la página.
const CORTE_DESCRIPCION = 420
function DeQueTrata({ evento }) {
  const [completa, setCompleta] = useState(false)
  const resumen = evento.veredicto?.de_que_trata
  const quienes = evento.veredicto?.quienes ?? []
  const descripcion = textoDescripcion(evento.descripcion)
  if (!resumen && !descripcion) return null
  const larga = descripcion && descripcion.length > CORTE_DESCRIPCION
  const mostrarDescripcion = descripcion && (!resumen || completa)
  return <section className="evento-de-que-trata">
    <h4>de qué trata</h4>
    {resumen && <p className="evento-resumen">{resumen}</p>}
    {quienes.length > 0 && <p className="evento-quienes"><span className="tenue">{quienes.length === 1 ? 'habla' : 'hablan'}</span> {quienes.map(q => q.rol ? `${q.nombre} (${q.rol})` : q.nombre).join(' · ')}</p>}
    {mostrarDescripcion && <p className="evento-descripcion">{larga && !completa ? descripcion.slice(0, CORTE_DESCRIPCION).trimEnd() + '…' : descripcion}</p>}
    {(resumen ? descripcion : larga) && <button type="button" className="btn btn-sm" onClick={() => setCompleta(x => !x)}>
      {completa ? (resumen ? 'Ocultar la descripción' : 'Ver menos') : (resumen ? 'Ver la descripción completa' : 'Ver todo')}
    </button>}
  </section>
}

function Veredicto({ v, evento, reglas }) {
  const plan = v.plan
  return <div className="eventos-veredicto">
    <div className="consola-linea eventos-envuelve">
      <span className={`evento-pastilla pastilla-${v.veredicto}`}>{VEREDICTO_TEXTO[v.veredicto]}</span>
      <strong>{v.motivo}</strong>
    </div>
    {v.razonamiento && <p className="eventos-razon">{v.razonamiento}</p>}
    {v.calculo_evento_entero && <div className="consola-linea eventos-envuelve">
      <span className="consola-etiqueta">calc</span>
      <span>{textoCalculo(v.calculo_evento_entero)}{v.calculo_plan && <span className="tenue"> · entero</span>}</span>
    </div>}
    {v.calculo_plan && <div className="consola-linea eventos-envuelve">
      <span className="consola-etiqueta" />
      <span>{textoCalculo(v.calculo_plan)} <span className="tenue">· {v.veredicto === 'recortado' ? 'recortado' : 'según el plan'}</span></span>
    </div>}
    {(v.viaje_detalle || v.preparacion_supuesta) && <div className="consola-linea eventos-envuelve">
      <span className="consola-etiqueta" />
      <span className="tenue">{v.viaje_detalle}{v.preparacion_supuesta && ' · el tiempo de prepararte es supuesto: las reglas no lo dicen'}</span>
    </div>}
    {plan && <div className="consola-linea eventos-envuelve">
      <span className="consola-etiqueta">plan</span>
      <span>{[plan.franja, plan.salir_de_casa && `salís ${plan.salir_de_casa}`, plan.llegar && `llegás ${plan.llegar}`, plan.volver && `te volvés ${plan.volver}`].filter(Boolean).join(' · ')}</span>
    </div>}
    {v.agenda && <div className="eventos-agenda">
      {v.agenda.vale.map((a, i) => <div key={`v${i}`} className="consola-linea eventos-envuelve"><span className="consola-etiqueta txt-ok">{i === 0 ? 'vale' : ''}</span><span>{a.item}{a.por_que && <span className="tenue"> — {a.por_que}</span>}</span></div>)}
      {v.agenda.saltear.map((a, i) => <div key={`s${i}`} className="consola-linea eventos-envuelve"><span className="consola-etiqueta tenue">{i === 0 ? 'skip' : ''}</span><span className="tenue">{a.item}{a.por_que && ` — ${a.por_que}`}</span></div>)}
    </div>}
    <div className="tenue eventos-pie">evaluado {new Date(evento.evaluado_at).toLocaleDateString('es-AR')} {horaAR(Date.parse(evento.evaluado_at))}
      {reglasMasNuevas(evento, reglas?.updated_at) && <span className="txt-corriendo"> · editaste las reglas después: re-evaluá para usarlas</span>}</div>
  </div>
}

// Una fila por plan: lo justo para decidir si abrirlo. Todo el detalle y las acciones van en DetalleEvento.
function FilaEvento({ evento, reglas, abrir, actualizado, color }) {
  const [evaluando, setEvaluando] = useState(false)
  const [aviso, setAviso] = useState('')
  const v = evento.veredicto
  const entrada = evento.tiene_entrada ? (evento.precio || 'con entrada') : 'libre'
  const decidido = ['fui', 'no_fui', 'descartado'].includes(evento.estado)

  async function evaluar() {
    setEvaluando(true); setAviso('')
    try { actualizado(await evaluarEvento(evento.id)) } catch (e) { setAviso(e.message); setEvaluando(false) }
  }

  return <div className="evento-fila">
    <button type="button" className="evento-abrir" onClick={abrir} aria-label={`Ver ${evento.nombre}`}>
      <FichaFecha iso={evento.inicio_at} color={color} />
      <span><strong>{evento.nombre}</strong><small>{[fechaTarjeta(evento.inicio_at, evento.fin_at), evento.lugar, entrada].filter(Boolean).join(' · ')}</small>
        {v && !decidido && <small className="evento-motivo">{v.motivo}{reglasMasNuevas(evento, reglas?.updated_at) && ' · cambiaste las reglas: volvé a evaluarlo'}</small>}
        {aviso && <small className="txt-error" role="alert">{aviso}</small>}</span>
    </button>
    {decidido ? <span className="evento-decidido">{etiquetaEstado(evento.estado)}</span>
      : v ? <span className={`evento-pastilla pastilla-${v.veredicto}`}>{VEREDICTO_TEXTO[v.veredicto]}</span>
        : <button className="btn btn-sm btn-primary" disabled={evaluando || !reglas} onClick={evaluar}>{evaluando ? 'Evaluando…' : 'Evaluar'}</button>}
  </div>
}

// Los próximos planes como islas; el bote sale hacia la primera. [x, y, radio, forma]
const PUERTOS = { ancho: [[395, 130, 62, 3], [640, 185, 56, 8], [880, 125, 66, 15]], angosto: [[268, 92, 46, 3], [110, 250, 44, 8], [275, 395, 46, 15]] }
const BANDERAS = ['coral', 'sol', 'blanca']
function MapaPlanes({ planes, frase, abrir, agregar }) {
  const angosto = useAngosto()
  const [ancho, alto] = angosto ? [390, 530] : [1000, 330]
  const islas = PUERTOS[angosto ? 'angosto' : 'ancho'], bote = angosto ? [85, 135] : [120, 205]
  const puntos = [bote, ...islas.slice(0, planes.length)]
  const ruta = puntos.slice(1).map(([x, y], i) => { const [a, b] = puntos[i], m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}` }).join('')
  const en = (x, y) => ({ left: `${x / ancho * 100}%`, top: `${y / alto * 100}%` })
  return <section className="hoy-mapa eventos-mapa">
    <header><div><h1>Eventos</h1><p>{frase}</p></div><button className="btn btn-primary" onClick={agregar}>+ Agregar evento</button></header>
    <div className="mapa-lienzo" style={{ aspectRatio: `${ancho} / ${alto}` }}>
      <svg viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true">
        <Luz id="eventos-luz" /><Olas ancho={ancho} alto={alto} cuantas={55} />
        {ruta && <path className="mapa-ruta" d={`M${bote[0]} ${bote[1]}${ruta}`} />}
        {islas.map(([x, y, r, forma], i) => <Isla key={forma} x={x} y={y} r={r} forma={forma} bandera={planes[i] && BANDERAS[i]} luz={planes[i] && 'eventos-luz'} />)}
        <circle cx={bote[0]} cy={bote[1] - 25} r="110" fill="url(#eventos-luz)" />
      </svg>
      <Bote style={{ ...en(bote[0], bote[1] + 14), width: `${(angosto ? 84 : 86) / ancho * 100}%` }} />
      {planes.map((e, i) => { const [x, y, r] = islas[i]; return <button key={e.id} className="mapa-cartel evento-cartel" style={en(x, y + r * 0.72 + 4)} title={e.nombre} onClick={() => abrir(e.id)}><b>{e.nombre}</b><span>{fechaTarjeta(e.inicio_at)}</span></button> })}
    </div>
  </section>
}

function DetalleEvento({ evento, reglas, editar, actualizado, cerrar }) {
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState('')

  async function evaluar() {
    setOcupado('evaluar'); setAviso('')
    try { actualizado(await evaluarEvento(evento.id)) } catch (e) { setAviso(e.message) }
    finally { setOcupado('') }
  }

  async function marcar(estado) {
    setOcupado(estado); setAviso('')
    const { data, error } = await supabase.from('eventos').update({ estado }).eq('id', evento.id).select().single()
    setOcupado('')
    if (error) { setAviso('no se pudo cambiar: ' + error.message); return }
    actualizado(data)
  }

  async function agregarACalendario() {
    setOcupado('calendario'); setAviso('')
    try {
      const { data, error } = await supabase.functions.invoke('google-calendar-edit', { body: eventoParaCalendario(evento, Intl.DateTimeFormat().resolvedOptions().timeZone) })
      let respuesta = data
      if (error?.context) { try { respuesta = await error.context.json() } catch { /* queda el error de conexión */ } }
      if (error || respuesta?.error || !respuesta?.evento) { setAviso(respuesta?.error || 'no se pudo agregar al calendario. probá de nuevo.'); return }
      const { data: guardado, error: errorGuardar } = await supabase.from('eventos').update({ calendario_evento_id: respuesta.evento.id }).eq('id', evento.id).select().single()
      if (errorGuardar) { setAviso('quedó en el calendario, pero no se pudo marcar acá: ' + errorGuardar.message); return }
      actualizado(guardado)
    } finally { setOcupado('') }
  }

  const datos = [
    ['cuándo', fechaEvento(evento.inicio_at, evento.fin_at)],
    ['lugar', evento.lugar],
    ['dirección', evento.direccion],
    ['entrada', evento.tiene_entrada ? (evento.precio || 'con entrada, sin precio cargado') : 'libre'],
    ['agenda', evento.agenda && 'cargada'],
    ['calendario', evento.calendario_evento_id && 'agregado ✓'],
    ['de dónde', evento.origen && evento.origen !== 'manual' ? `lo trajo el buscador (${evento.origen})` : 'cargado a mano'],
  ].filter(([, valor]) => valor)

  return <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && !ocupado && cerrar()}>
    <div className="modal consola-modal evento-detalle" role="dialog" aria-label={evento.nombre}>
      <div className="modal-head">
        <div>
          <h3 className="evento-detalle-nombre">{evento.nombre}</h3>
          <span className={`eventos-estado eventos-estado-${evento.estado}`}>{etiquetaEstado(evento.estado)}</span>
        </div>
        <button className="close-x" disabled={!!ocupado} onClick={cerrar} aria-label="Cerrar">✕</button>
      </div>
      <div className="modal-body">
        <dl className="evento-detalle-datos">
          {datos.map(([etiqueta, valor]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd>{valor}</dd></div>)}
          {evento.url && <div><dt>web</dt><dd><a href={evento.url} target="_blank" rel="noreferrer">abrir la página del evento ↗</a></dd></div>}
        </dl>
        <DeQueTrata evento={evento} />
        {evento.veredicto ? <Veredicto v={evento.veredicto} evento={evento} reglas={reglas} /> : <p className="tenue">sin evaluar todavía.</p>}
        {aviso && <p className="txt-error" role="status">{aviso}</p>}
      </div>
      <div className="modal-foot evento-detalle-acciones">
        <button className="btn btn-sm btn-primary" disabled={!!ocupado} onClick={evaluar}>{ocupado === 'evaluar' ? 'Evaluando…' : evento.veredicto ? 'Re-evaluar' : 'Evaluar'}</button>
        {!evento.calendario_evento_id && <button className="btn btn-sm" disabled={!!ocupado} onClick={agregarACalendario}>{ocupado === 'calendario' ? 'Agregando…' : 'Agregar a calendario'}</button>}
        <button className="btn btn-sm" disabled={!!ocupado} onClick={editar}>Editar</button>
        {evento.estado !== 'fui' && <button className="btn btn-sm" disabled={!!ocupado} onClick={() => marcar('fui')}>Fui</button>}
        {evento.estado !== 'no_fui' && <button className="btn btn-sm" disabled={!!ocupado} onClick={() => marcar('no_fui')}>No fui</button>}
        {evento.estado !== 'descartado' && <button className="btn btn-sm" disabled={!!ocupado} onClick={() => marcar('descartado')}>Descartar</button>}
      </div>
    </div>
  </div>
}

export default function Eventos() {
  const [eventos, setEventos] = useState([])
  const [reglas, setReglas] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState('proximos')
  const [editando, setEditando] = useState(null)
  const [viendoReglas, setViendoReglas] = useState(false)
  const [viendoId, setViendoId] = useState(null)
  const ahora = useReloj()

  const cargar = useCallback(async () => {
    setError('')
    const [ev, re] = await Promise.all([
      supabase.from('eventos').select('*').order('inicio_at'),
      supabase.from('reglas_personales').select('*').maybeSingle(),
    ])
    setCargando(false)
    if (ev.error) { setError('no se pudieron cargar los eventos: ' + ev.error.message); return }
    setEventos(ev.data || [])
    setReglas(re.data || null)
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const actualizado = useCallback(e => setEventos(prev => {
    const resto = prev.filter(x => x.id !== e.id)
    return [...resto, e].sort((a, b) => a.inicio_at.localeCompare(b.inicio_at))
  }), [])

  const visibles = eventos.filter(e => filtro === 'todos' || (filtro === 'pasados') === esPasado(e, ahora))
  if (filtro === 'pasados') visibles.reverse()
  const grupo = estados => visibles.filter(e => estados.includes(e.estado))
  const porEvaluar = grupo(['anotado']), evaluados = grupo(['evaluado']), decididos = grupo(['fui', 'no_fui', 'descartado'])
  const filas = (lista, vacio) => (cargando ? null : lista.length === 0
    ? <p className="tenue">{vacio}</p>
    : <div className="evento-filas">{lista.map((e, i) => <FilaEvento key={e.id} evento={e} reglas={reglas} color={i} actualizado={actualizado} abrir={() => setViendoId(e.id)} />)}</div>)
  // Se busca por id para que la ventana muestre siempre la versión actualizada (después de evaluar o marcar).
  const viendo = viendoId ? eventos.find(e => e.id === viendoId) : null
  const enFiltro = FILTROS.find(f => f.id === filtro)?.label
  const planes = planesALaVista(eventos, ahora), temas = temasReglas(reglas?.contenido)
  const faltan = planesALaVista(eventos, ahora, Infinity).filter(e => e.estado === 'anotado').length
  const frase = cargando ? '' : faltan ? `${faltan === 1 ? 'Un puerto' : `${faltan} puertos`} a la vista para decidir.` : planes.length ? 'Ya evaluaste todo lo que viene.' : 'Mar en calma: no hay planes por delante.'

  return <div className="consola">
    <MapaPlanes planes={planes} frase={frase} abrir={setViendoId} agregar={() => setEditando('nuevo')} />

    {!cargando && !reglas && <p className="txt-corriendo">No hay reglas cargadas: sin reglas no se puede evaluar. <button className="btn btn-sm" onClick={() => setViendoReglas(true)}>Cargar reglas</button></p>}
    {error && <p className="txt-error">{error}</p>}
    {cargando && <p className="tenue">Cargando…</p>}

    <div className="eventos-columnas">
      <Bloque titulo="Por evaluar" accion={<span className="bloque-nota">{porEvaluar.length || ''}</span>}>
        {filas(porEvaluar, `Nada por evaluar ${ENTRE[filtro]}.`)}
        {porEvaluar.length > 0 && <p className="eventos-ayuda">Evaluar lo compara con tus reglas y te dice si vale la pena el viaje.</p>}
      </Bloque>
      <Bloque titulo="Evaluados">
        {filas(evaluados, `Ninguno evaluado ${ENTRE[filtro]}.`)}
        <h2 className="eventos-segundo">Decididos</h2>
        {filas(decididos, `Nada decidido ${ENTRE[filtro]}. Acá van los que marques como fui, no fui o descartado.`)}
      </Bloque>
      <Bloque titulo="Tus reglas">
        {temas.length > 0 && <ol className="eventos-temas">{temas.slice(0, 5).map((t, i) => <li key={t.titulo}><span className={`ficha ficha-${i}`}><b>{i + 1}</b></span><span><strong>{t.titulo}</strong>{t.texto && <small>{t.texto}</small>}</span></li>)}</ol>}
        {temas.length > 5 && <p className="tenue">{temas.length === 6 ? 'Y un tema más.' : `Y ${temas.length - 5} temas más.`}</p>}
        <button className="btn eventos-cambiar" onClick={() => setViendoReglas(true)}>{reglas ? 'Cambiar mis reglas' : 'Cargar mis reglas'}</button>
      </Bloque>
    </div>

    <Pie titulo="Mostrando" resumen={`eventos ${enFiltro}`} boton="Cambiar">
      <div className="consola-acciones">
        {FILTROS.map(f => <button key={f.id} className={`btn btn-sm${filtro === f.id ? ' btn-primary' : ''}`} onClick={() => setFiltro(f.id)}>{f.label}</button>)}
        <button className="btn btn-sm" onClick={cargar}>Recargar</button>
      </div>
    </Pie>

    {viendo && <DetalleEvento evento={viendo} reglas={reglas} actualizado={actualizado} cerrar={() => setViendoId(null)}
      editar={() => { setViendoId(null); setEditando(viendo) }} />}
    {editando && <FormEvento evento={editando === 'nuevo' ? null : editando} cerrar={() => setEditando(null)}
      guardado={e => { setEditando(null); actualizado(e) }}
      borrado={id => { setEditando(null); setEventos(prev => prev.filter(x => x.id !== id)) }} />}
    {viendoReglas && <EditarReglas reglas={reglas} cerrar={() => setViendoReglas(false)} guardado={r => { setViendoReglas(false); setReglas(r) }} />}
  </div>
}
