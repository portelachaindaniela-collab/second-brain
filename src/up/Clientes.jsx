import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { SERVICIOS_BASE as SERVICIOS_POR_DEFECTO } from '../../supabase/functions/up-clientes/logic.mjs'
import { ESTADOS, NOMBRE_RED, filtrarClientes, contarPorEstado, busquedas, linkMail, linkWhatsapp } from './clientes.mjs'

const CAMPOS = 'id,rubro,ciudad,nombre,direccion,telefono,web,maps_url,nota,resenas,emails,redes,faltas,puntaje,estado,asunto,mensaje,contactado_at'
const guardado = (clave, porDefecto) => { try { return localStorage.getItem(clave) ?? porDefecto } catch { return porDefecto } }

async function llamar(body) {
  const { data, error } = await supabase.functions.invoke('up-clientes', { body })
  if (error) {
    const detalle = await error.context?.json?.().catch(() => null)
    throw new Error(detalle?.error || 'No se pudo conectar con la función de Clientes.')
  }
  if (data?.error) throw new Error(data.error)
  return data
}

function Negocio({ c, servicios, firma, cambiar }) {
  const [abierto, setAbierto] = useState(false)
  const [asunto, setAsunto] = useState(c.asunto || '')
  const [mensaje, setMensaje] = useState(c.mensaje || '')
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState('')

  async function redactar() {
    setOcupado('redactar'); setAviso('')
    try {
      const { cliente } = await llamar({ redactar: { id: c.id, servicios, firma } })
      setAsunto(cliente.asunto || ''); setMensaje(cliente.mensaje || ''); setAbierto(true)
      cambiar(c, cliente, true)
    } catch (e) { setAviso(e.message) }
    setOcupado('')
  }

  async function guardar(extra = {}) {
    setOcupado('guardar'); setAviso('')
    const ok = await cambiar(c, { asunto: asunto.trim() || null, mensaje: mensaje.trim() || null, ...extra })
    setOcupado('')
    return ok
  }

  const conTexto = { ...c, asunto, mensaje }
  const mail = linkMail(conTexto)
  const wa = linkWhatsapp(conTexto)
  const redes = Object.entries(c.redes || {})

  return (
    <li className="up-cli">
      <div className="up-cli-cab">
        <div>
          <h3 className="up-cli-nombre">{c.nombre}</h3>
          <div className="up-cli-meta">
            {c.rubro} · {c.ciudad}
            {c.nota != null ? ` · ★ ${String(c.nota).replace('.', ',')} (${c.resenas} reseñas)` : ' · sin reseñas'}
          </div>
        </div>
        <select className="up-campo up-cli-estado" value={c.estado} onChange={e => cambiar(c, { estado: e.target.value, ...(e.target.value === 'contactado' && !c.contactado_at && { contactado_at: new Date().toISOString() }) })} aria-label="Estado">
          {ESTADOS.map(e => <option key={e.id} value={e.id}>{e.uno}</option>)}
        </select>
      </div>
      <div className="up-cli-datos">
        {c.maps_url && <a href={c.maps_url} target="_blank" rel="noreferrer">Google Maps</a>}
        {c.web && <a href={c.web} target="_blank" rel="noreferrer">Web</a>}
        {redes.map(([red, url]) => <a key={red} href={url} target="_blank" rel="noreferrer">{NOMBRE_RED[red] || red}</a>)}
        {c.telefono && <span>{c.telefono}</span>}
        {c.emails?.length > 0 ? <span>{c.emails.join(', ')}</span> : <span className="up-cli-sin">Sin mail en su web</span>}
      </div>
      {c.faltas?.length > 0 && (
        <ul className="up-cli-faltas">
          {c.faltas.map(f => <li key={f.clave}>{f.texto}</li>)}
        </ul>
      )}
      {aviso && <p role="alert" className="up-error">{aviso}</p>}
      {abierto ? (
        <div className="up-cli-mail">
          <label className="up-campo-l">Asunto<input className="up-campo" value={asunto} onChange={e => setAsunto(e.target.value)} /></label>
          <label className="up-campo-l">Mensaje<textarea className="up-editor" rows={8} value={mensaje} onChange={e => setMensaje(e.target.value)} /></label>
          <div className="up-acciones">
            <button className="up-btn" disabled={!!ocupado} onClick={redactar}>{ocupado === 'redactar' ? 'Escribiendo…' : 'Escribir otro'}</button>
            <button className="up-btn" disabled={!!ocupado} onClick={() => setAbierto(false)}>Cerrar</button>
            <button className="up-btn" disabled={!!ocupado} onClick={() => guardar()}>Guardar</button>
            {wa && <a className="up-btn up-cli-a" href={wa} target="_blank" rel="noreferrer" onClick={() => guardar(c.estado === 'nuevo' ? { estado: 'contactado', contactado_at: new Date().toISOString() } : {})}>WhatsApp</a>}
            {mail && <a className="up-btn up-btn-p up-cli-a" href={mail} onClick={() => guardar(c.estado === 'nuevo' ? { estado: 'contactado', contactado_at: new Date().toISOString() } : {})}>Abrir en mi correo</a>}
          </div>
          {!mail && !wa && <p className="up-cli-nota">No encontré mail ni WhatsApp: copiá el mensaje y mandáselo por Instagram o llamalos.</p>}
        </div>
      ) : (
        <div className="up-acciones up-acciones-izq">
          {c.mensaje
            ? <button className="up-btn" onClick={() => setAbierto(true)}>Ver mail</button>
            : <button className="up-btn up-btn-p" disabled={!!ocupado} onClick={redactar}>{ocupado === 'redactar' ? 'Escribiendo…' : 'Escribir mail'}</button>}
        </div>
      )}
    </li>
  )
}

export default function Clientes() {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')
  const [rubro, setRubro] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [resultado, setResultado] = useState(null) // { texto, siguiente, rubro, ciudad }
  const [estado, setEstado] = useState('nuevo')
  const [filtro, setFiltro] = useState('')
  const [servicios, setServicios] = useState(() => guardado('up_clientes_servicios', SERVICIOS_POR_DEFECTO))
  const [firma, setFirma] = useState(() => guardado('up_clientes_firma', ''))
  const [verOferta, setVerOferta] = useState(false)

  const cargar = useCallback(() => supabase.from('up_clientes').select(CAMPOS).order('created_at', { ascending: false }).limit(1000)
    .then(({ data, error }) => {
      if (error) { setError('No se pudieron cargar los negocios: ' + error.message); return }
      setLista(data || [])
    }), [])

  useEffect(() => { cargar() }, [cargar])

  async function buscar(pagina = null, r = rubro, ci = ciudad) {
    setBuscando(true); setResultado(null)
    try {
      const d = await llamar({ buscar: { rubro: r, ciudad: ci, pagina } })
      setResultado({ texto: d.encontrados ? `Encontré ${d.encontrados} negocios (${d.nuevos} nuevos).` : 'No encontré negocios con esa búsqueda.', siguiente: d.siguiente, rubro: r, ciudad: ci })
      setEstado('nuevo'); setFiltro('')
      await cargar()
    } catch (e) { setResultado({ error: e.message }) }
    setBuscando(false)
  }

  // Cambia un negocio en la base (o solo en pantalla, si ya viene guardado de la función).
  async function cambiar(c, cambios, yaGuardado = false) {
    if (!yaGuardado) {
      const { data, error } = await supabase.from('up_clientes').update({ ...cambios, updated_at: new Date().toISOString() }).eq('id', c.id).select(CAMPOS).single()
      if (error) { setError('No se pudo guardar: ' + error.message); return false }
      cambios = data
    }
    setLista(l => l.map(x => (x.id === c.id ? { ...x, ...cambios } : x)))
    return true
  }

  function guardarOferta() {
    try { localStorage.setItem('up_clientes_servicios', servicios); localStorage.setItem('up_clientes_firma', firma) } catch { /* sin almacenamiento */ }
    setVerOferta(false)
  }

  if (!lista && !error) return <p className="up-vacio">Cargando…</p>
  const cuentas = contarPorEstado(lista || [])
  const visibles = filtrarClientes(lista || [], estado, filtro)

  return (
    <>
      <div className="up-enc">
        <div className="up-antetitulo">Clientes · {(lista || []).length} negocios</div>
        <h2 className="up-titular-1">Negocios para ofrecerles marketing</h2>
        <p className="up-bajada">Elegí un rubro y una ciudad: busco los negocios en Google Maps, leo su web, saco mails y redes y te marco qué les falta. El mail lo escribo yo, pero lo mandás vos.</p>
        {error && <p role="alert" className="up-error">{error}</p>}
      </div>

      <form className="up-cli-form" onSubmit={e => { e.preventDefault(); buscar() }}>
        <label className="up-campo-l">Rubro<input className="up-campo" value={rubro} onChange={e => setRubro(e.target.value)} placeholder="Ej.: gimnasios, cafeterías, dentistas" /></label>
        <label className="up-campo-l">Ciudad o barrio<input className="up-campo" value={ciudad} onChange={e => setCiudad(e.target.value)} placeholder="Ej.: Palermo, Buenos Aires" /></label>
        <button className="up-btn up-btn-p" disabled={buscando || rubro.trim().length < 2 || ciudad.trim().length < 2}>{buscando ? 'Buscando… (tarda un minuto)' : 'Buscar'}</button>
      </form>
      {resultado?.error && <p role="alert" className="up-aviso-nota up-aviso-error">{resultado.error}</p>}
      {resultado?.texto && (
        <p className="up-aviso-nota up-aviso-ok">
          {resultado.texto}{' '}
          {resultado.siguiente && <button className="up-link" disabled={buscando} onClick={() => buscar(resultado.siguiente, resultado.rubro, resultado.ciudad)}>Buscar 20 más</button>}
        </p>
      )}

      <div className="up-cli-oferta">
        {verOferta ? (
          <div className="up-plan-form">
            <label className="up-campo-l">Qué ofrecés (lo usa el mail)<textarea className="up-editor" rows={3} value={servicios} onChange={e => setServicios(e.target.value)} /></label>
            <label className="up-campo-l">Firma<input className="up-campo" value={firma} onChange={e => setFirma(e.target.value)} placeholder="Ej.: Daniela · Marketing para negocios · 341 555-5555" /></label>
            <div className="up-acciones"><button className="up-btn up-btn-p" onClick={guardarOferta}>Listo</button></div>
          </div>
        ) : <button className="up-link" onClick={() => setVerOferta(true)}>Qué ofrecés y tu firma</button>}
      </div>

      <nav className="up-cli-pest">
        {ESTADOS.map(e => (
          <button key={e.id} className={estado === e.id ? 'on' : ''} onClick={() => setEstado(e.id)}>{e.label} <span>{cuentas[e.id]}</span></button>
        ))}
        {busquedas(lista || []).length > 1 && (
          <select className="up-campo up-cli-filtro" value={filtro} onChange={e => setFiltro(e.target.value)} aria-label="Búsqueda">
            <option value="">Todas las búsquedas</option>
            {busquedas(lista || []).map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        )}
      </nav>

      {visibles.length === 0
        ? <p className="up-vacio">{estado === 'nuevo' ? 'No hay negocios por contactar. Hacé una búsqueda arriba.' : 'Nada en esta lista.'}</p>
        : <ul className="up-cli-lista">{visibles.map(c => <Negocio key={c.id} c={c} servicios={servicios} firma={firma} cambiar={cambiar} />)}</ul>}
    </>
  )
}
