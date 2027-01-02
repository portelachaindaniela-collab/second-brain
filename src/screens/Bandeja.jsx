import { useEffect, useState } from 'react'
import { supabase, fechaCorta } from '../supabase.js'
import { CabeceraPantalla } from '../estructura.jsx'
import { FichaLetra } from './Mar.jsx'

// enBloque: va dentro de un Bloque de Mail y Calendario, sin cabecera propia; los filtros los maneja la pantalla
// (arriba del bloque) y llegan por props; la lista scrollea dentro del bloque para no estirar la página. Dentro de un proyecto se usa sola, con sus filtros arriba como siempre.
export default function Bandeja({ abrirMail, revision, proyectoId, enBloque = false, filtros }) {
  const [mails, setMails] = useState([])
  const [busquedaPropia, setBusqueda] = useState('')
  const [sinLeerPropio, setSinLeer] = useState(false)
  const busqueda = enBloque ? filtros?.busqueda ?? '' : busquedaPropia
  const sinLeer = enBloque ? !!filtros?.sinLeer : sinLeerPropio
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [pagina, setPagina] = useState(0)
  const [total, setTotal] = useState(0)
  useEffect(() => {
    let vivo = true
    setCargando(true); setError('')
    let query = supabase.from('emails').select('id,gmail_id,subject,from_name,from_addr,received_at,is_unread', { count:'exact' }).order('received_at', { ascending:false }).range(pagina * 50, pagina * 50 + 49)
    if (proyectoId) query = query.eq('project_id', proyectoId)
    if (sinLeer) query = query.eq('is_unread', true)
    if (busqueda.trim()) query = query.ilike('subject', '%' + busqueda.trim().replace(/[%_]/g, '') + '%')
    query.then(({ data, count, error }) => { if (!vivo) return; if (error) setError('No se pudieron cargar los mails: ' + error.message); else { setMails(data || []); setTotal(count || 0) }; setCargando(false) }).catch(() => { if (vivo) { setError('No se pudo conectar. Probá nuevamente.'); setCargando(false) } })
    return () => { vivo = false }
  }, [revision, proyectoId, pagina, sinLeer, busqueda])
  // Si cambian los filtros desde el pie, se vuelve a la primera página.
  useEffect(() => { setPagina(0) }, [busqueda, sinLeer])
  return <div>
    {!enBloque && <><CabeceraPantalla titulo="Mail" subtitulo={`Mensajes sincronizados de Google · ${total}`} />
    <div className="action-row"><input aria-label="Buscar por asunto" placeholder="Buscar por asunto" value={busqueda} onChange={e => { setBusqueda(e.target.value); setPagina(0) }} /><label className="check-label"><input type="checkbox" checked={sinLeer} onChange={e => { setSinLeer(e.target.checked); setPagina(0) }} />Sin leer</label></div></>}
    {error && <p role="alert" className="feedback-error">{error}</p>}
    <div className={enBloque ? 'bloque-scroll' : 'card'}>{cargando ? <p className="empty-state">Cargando…</p> : mails.length === 0 ? <p className="empty-state">No hay mensajes para mostrar.</p> : mails.map(m => <button className={`list-item mail-row${m.is_unread ? ' sin-leer' : ''}`} key={m.id} disabled={!m.gmail_id} onClick={() => abrirMail(m.gmail_id)}><FichaLetra texto={m.from_name || m.from_addr} /><span className="list-main"><strong>{m.is_unread && <i className="mail-punto" role="img" aria-label="Sin leer" />}{m.from_name || m.from_addr || '(sin remitente)'}</strong><span className="mail-subject">{m.subject || '(sin asunto)'}</span></span><span className="list-side">{fechaCorta(m.received_at)}</span></button>)}</div>
    <div className="pagination"><button className="btn btn-sm" disabled={pagina === 0 || cargando} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>Página {pagina + 1}</span><button className="btn btn-sm" disabled={(pagina + 1) * 50 >= total || cargando} onClick={() => setPagina(p => p + 1)}>Siguiente</button></div>
  </div>
}
