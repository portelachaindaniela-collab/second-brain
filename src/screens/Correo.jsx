import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase.js'
import { CabeceraPantalla, Bloques, Bloque } from '../estructura.jsx'
import { DANIELA, MARIA, FILTROS, hilos, filtrar, sinLeer, destinatarios, nombreDe, cuando } from '../correo.mjs'
import { extraerIdeas } from '../pdg/comercial.mjs'
import { mandarAUp } from '../pdg/datos.js'
import Md from '../pdg/Md.jsx'
import MisionesMaria, { llamarMaria } from './MisionesMaria.jsx'
import './Correo.css'

// Correo de Second Brain: lo que te mandan los agentes (y María con sus misiones) llega acá, y desde acá les escribís.
// No hay correo de afuera: todo queda adentro de SB.

async function contestar(id) {
  const { data, error } = await supabase.functions.invoke('oficina-chat', { body: { correo: id } })
  let r = data
  if (error?.context) { try { r = await error.context.json() } catch { /* queda el error genérico */ } }
  if (error || r?.error) throw new Error(r?.error || 'No pudo contestar.')
  return r
}

function IdeasUp({ texto }) {
  const [hechas, setHechas] = useState({})
  const ideas = extraerIdeas(texto)
  if (!ideas.length) return null
  async function mandar(idea) {
    setHechas(h => ({ ...h, [idea]: 'mandando' }))
    try {
      const fecha = await mandarAUp(idea)
      setHechas(h => ({ ...h, [idea]: `En UP el ${new Date(`${fecha}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}` }))
    } catch (e) { setHechas(h => ({ ...h, [idea]: 'No se pudo: ' + e.message })) }
  }
  return <div className="correo-ideas">
    <strong>Mandar ideas al calendario de UP</strong>
    {ideas.map(idea => <div key={idea} className="correo-idea">
      <span>{idea}</span>
      {hechas[idea] && hechas[idea] !== 'mandando' ? <small>{hechas[idea]}</small>
        : <button className="btn btn-sm" disabled={hechas[idea] === 'mandando'} onClick={() => mandar(idea)}>{hechas[idea] ? 'Mandando…' : '→ UP'}</button>}
    </div>)}
  </div>
}

function Hilo({ hilo, nombres, alCambiar, volver }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const otro = hilo.conQuien
  const ultimoDeEl = [...hilo.mensajes].reverse().find(m => m.de !== DANIELA)

  async function responder(e) {
    e.preventDefault()
    if (!texto.trim() || otro === DANIELA) return
    setOcupado(true); setAviso('')
    const asunto = /^re:/i.test(hilo.asunto) ? hilo.asunto : `Re: ${hilo.asunto}`
    const { data: nuevo, error } = await supabase.from('sb_correo').insert({ de: DANIELA, para: otro, asunto: asunto.slice(0, 200), cuerpo: texto.trim(), hilo_id: hilo.raiz, mision_id: hilo.mision_id, leido: true }).select('id').single()
    if (error) { setAviso('No se pudo mandar: ' + error.message); setOcupado(false); return }
    setTexto(''); alCambiar()
    try {
      // En el hilo de una misión, lo que le decís a María también cambia cómo sigue la misión.
      if (otro === MARIA && hilo.mision_id) await llamarMaria({ mision_id: hilo.mision_id, indicacion: texto.trim() }).catch(() => {})
      await contestar(nuevo.id)
    } catch (err) { setAviso(`Se mandó, pero ${nombreDe(otro, nombres)} no pudo contestar todavía: ${err.message}`) }
    setOcupado(false); alCambiar()
  }

  return <div className="correo-hilo">
    <div className="correo-hilo-cab">
      <button className="btn btn-sm" onClick={volver}>‹ Bandeja</button>
      <h2>{hilo.asunto}</h2>
      <span className="tenue">con {nombreDe(otro, nombres)}</span>
    </div>
    {hilo.mensajes.map(m => <article key={m.id} className={`correo-msj${m.de === DANIELA ? ' mio' : ''}`}>
      <header><strong>{nombreDe(m.de, nombres)}</strong><span className="tenue">para {nombreDe(m.para, nombres)} · {cuando(m.creado)}</span></header>
      {m.asunto !== hilo.asunto && <p className="correo-msj-asunto">{m.asunto}</p>}
      <Md texto={m.cuerpo} />
      {m.de !== DANIELA && <IdeasUp texto={m.cuerpo} />}
    </article>)}
    {otro !== DANIELA && <form className="correo-responder" onSubmit={responder}>
      <textarea rows={4} value={texto} onChange={e => setTexto(e.target.value)} placeholder={`Responderle a ${nombreDe(otro, nombres)}${otro === MARIA && hilo.mision_id ? ' (lo que le digas cambia cómo sigue la misión)' : ''}`} aria-label="Respuesta" />
      <div className="correo-responder-pie">
        {ocupado && <small className="tenue">{nombreDe(otro, nombres)} está escribiendo… puede tardar un minuto.</small>}
        {!ultimoDeEl && !ocupado && <small className="tenue">Te contesta por acá.</small>}
        <button className="btn btn-primary" disabled={ocupado || !texto.trim()}>Mandar</button>
      </div>
    </form>}
    {aviso && <p role="alert" className="feedback-error">{aviso}</p>}
  </div>
}

function Redactar({ lista, alMandar, cerrar }) {
  const [para, setPara] = useState(MARIA)
  const [asunto, setAsunto] = useState('')
  const [cuerpo, setCuerpo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const equipos = [...new Set(lista.map(x => x.equipo))]
  async function mandar(e) {
    e.preventDefault()
    setOcupado(true); setAviso('')
    const { data, error } = await supabase.from('sb_correo').insert({ de: DANIELA, para, asunto: asunto.trim().slice(0, 200), cuerpo: cuerpo.trim(), leido: true }).select('id').single()
    if (error) { setAviso('No se pudo mandar: ' + error.message); setOcupado(false); return }
    alMandar(data.id)
    try { await contestar(data.id) } catch (err) { setAviso(`Se mandó, pero no pudo contestar todavía: ${err.message}`); setOcupado(false); return }
    setOcupado(false); cerrar()
  }
  return <form className="correo-redactar" onSubmit={mandar}>
    <label>Para
      <select value={para} onChange={e => setPara(e.target.value)}>
        {equipos.map(eq => <optgroup key={eq} label={eq}>{lista.filter(x => x.equipo === eq).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}
      </select>
    </label>
    <label>Asunto<input value={asunto} onChange={e => setAsunto(e.target.value)} maxLength={200} /></label>
    <label>Mensaje<textarea rows={6} value={cuerpo} onChange={e => setCuerpo(e.target.value)} /></label>
    <div className="correo-responder-pie">
      {ocupado && <small className="tenue">Mandado. Está escribiendo la respuesta…</small>}
      <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
      <button className="btn btn-primary" disabled={ocupado || !asunto.trim() || !cuerpo.trim()}>Mandar</button>
    </div>
    {aviso && <p role="alert" className="feedback-error">{aviso}</p>}
  </form>
}

// incrustado: dentro de la Oficina (sin cabecera de pantalla ni misiones, que la Oficina ya muestra).
export default function Correo({ alLeer, incrustado = false }) {
  const [correos, setCorreos] = useState(null)
  const [gente, setGente] = useState({ trabajadores: [], pdg: [] })
  const [filtro, setFiltro] = useState('recibidos')
  const [buscar, setBuscar] = useState('')
  const [abierto, setAbierto] = useState(null)
  const [redactando, setRedactando] = useState(false)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.from('sb_correo').select('id,de,para,asunto,cuerpo,hilo_id,mision_id,leido,creado').order('creado', { ascending: false }).limit(400)
    if (e) { setError('No se pudo leer el correo: ' + e.message); return }
    setError(''); setCorreos(data)
  }, [])
  useEffect(() => {
    cargar()
    Promise.all([supabase.from('trabajadores').select('clave,nombre').order('id'), supabase.from('pdg_agentes').select('clave,nombre,orden').order('orden')])
      .then(([t, p]) => setGente({ trabajadores: t.data || [], pdg: p.data || [] }))
    // Lo que llega mientras la pantalla está abierta aparece solo.
    const canal = supabase.channel('sb_correo').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sb_correo' }, cargar).subscribe()
    const t = setInterval(cargar, 60000)
    return () => { supabase.removeChannel(canal); clearInterval(t) }
  }, [cargar])

  const lista = useMemo(() => destinatarios(gente), [gente])
  const nombres = useMemo(() => Object.fromEntries(lista.map(x => [x.id, x.nombre])), [lista])
  const todos = useMemo(() => hilos(correos || []), [correos])
  const visibles = filtrar(todos, filtro, buscar)
  const hilo = todos.find(h => h.raiz === abierto)

  // Al abrir un hilo, lo que te mandaron queda leído.
  useEffect(() => {
    if (!hilo?.sinLeer) return
    const ids = hilo.mensajes.filter(m => m.para === DANIELA && !m.leido).map(m => m.id)
    supabase.from('sb_correo').update({ leido: true }).in('id', ids).then(() => { cargar(); alLeer?.() })
  }, [hilo, cargar, alLeer])

  const abrirMision = id => { setFiltro('misiones'); const h = todos.find(x => x.mision_id === id); if (h) setAbierto(h.raiz) }
  const cantidad = sinLeer(correos || [])

  const filtros = <div className="correo-filtros">
    {FILTROS.map(([v, l]) => <button key={v} className={`btn btn-sm${filtro === v ? ' btn-primary' : ''}`} onClick={() => setFiltro(v)}>{l}</button>)}
  </div>
  const bandeja = redactando ? <Redactar lista={lista} alMandar={id => { setAbierto(id); cargar() }} cerrar={() => setRedactando(false)} />
    : hilo ? <Hilo key={hilo.raiz} hilo={hilo} nombres={nombres} alCambiar={cargar} volver={() => setAbierto(null)} />
      : <>
        <input className="correo-buscar" type="search" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar en el correo" aria-label="Buscar en el correo" />
        {correos === null ? <p className="tenue">Cargando…</p>
          : visibles.length === 0 ? <p className="tenue">{filtro === 'misiones' ? 'Todavía no hay misiones. Encargale una a María.' : 'Nada por acá todavía.'}</p>
            : <ul className="correo-lista">{visibles.map(h => <li key={h.raiz}>
              <button className={`correo-fila${h.sinLeer ? ' nuevo' : ''}`} onClick={() => { setAbierto(h.raiz); setRedactando(false) }}>
                <span className="correo-fila-de">{nombreDe(h.conQuien, nombres)}{h.mensajes.length > 1 && <em> {h.mensajes.length}</em>}</span>
                <span className="correo-fila-texto"><strong>{h.asunto}</strong><span> — {String(h.ultimo.cuerpo).replace(/[#*`>]/g, '').slice(0, 140)}</span></span>
                <span className="correo-fila-cuando">{cuando(h.ultimo.creado)}</span>
              </button>
            </li>)}</ul>}
      </>

  if (incrustado) return <div className="correo correo-incrustado">
    {error && <p role="alert" className="feedback-error">{error}</p>}
    <div className="correo-barra">
      {!hilo && !redactando ? filtros : <span className="tenue">{hilo ? 'Conversación' : 'Correo nuevo'}</span>}
      <span className="correo-barra-der">
        {cantidad > 0 && <small>{cantidad} sin leer</small>}
        {!redactando && <button className="btn btn-sm btn-primary" onClick={() => { setRedactando(true); setAbierto(null) }}>Escribir</button>}
      </span>
    </div>
    {bandeja}
  </div>

  return <div className="correo">
    <CabeceraPantalla sobretitulo="Second Brain" titulo="Correo" subtitulo="Lo que te mandan María y los agentes. No hay correo de afuera: todo queda acá."
      cargando={correos === null}
      cifras={[{ valor: cantidad, etiqueta: 'Sin leer', nivel: cantidad ? 'aviso' : undefined }, { valor: todos.length, etiqueta: 'Conversaciones' }]}
      accion={<button className="btn btn-primary" onClick={() => { setRedactando(true); setAbierto(null) }}>Escribir</button>} />
    {error && <p role="alert" className="feedback-error">{error}</p>}
    <Bloques disposicion="principal">
      <Bloque titulo={hilo ? 'Conversación' : redactando ? 'Correo nuevo' : 'Bandeja'} accion={!hilo && !redactando && filtros}>
        {bandeja}
      </Bloque>
      <Bloque titulo="Misiones de María">
        <MisionesMaria nombres={nombres} abrirCorreo={abrirMision} limite={4} />
      </Bloque>
    </Bloques>
  </div>
}
