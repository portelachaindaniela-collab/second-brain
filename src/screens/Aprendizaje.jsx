import { useEffect, useState } from 'react'
import { supabase, fechaCorta } from '../supabase.js'
import { CabeceraPantalla, Bloques, Bloque } from '../estructura.jsx'
import { limpiarHandle, leerPegado } from '../../supabase/functions/aprendizaje/logic.mjs'

const DUPLICADO = '23505'

// "2026-12-28" → "28/12 al 03/01"
function textoSemana(lunes) {
  const desde = new Date(`${lunes}T12:00:00`), hasta = new Date(desde)
  hasta.setDate(hasta.getDate() + 6)
  return `${fechaCorta(desde)} al ${fechaCorta(hasta)}`
}

function Resumen({ resumen }) {
  return (
    <>
      <ol className="aprendizaje-ideas">
        {resumen.ideas.map((idea, i) => (
          <li key={i}>
            {idea.texto}{' '}
            <a href={idea.url || `https://x.com/${idea.handle}`} target="_blank" rel="noreferrer">@{idea.handle}{idea.url ? ' · ver post' : ''}</a>
          </li>
        ))}
      </ol>
      <h3 className="aprendizaje-repaso">Para repasar</h3>
      <ul className="aprendizaje-ideas">{resumen.preguntas.map((p, i) => <li key={i}>{p}</li>)}</ul>
    </>
  )
}

function Cuentas({ cuentas, cargar }) {
  const [handle, setHandle] = useState('')
  const [nota, setNota] = useState('')
  const [editando, setEditando] = useState(null) // cuenta abierta: { id, handle, nota }
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function correr(pedido, alTerminar) {
    setOcupado(true); setError('')
    const { error } = await pedido
    setOcupado(false)
    if (error) { setError(error.code === DUPLICADO ? 'Esa cuenta ya está en la lista.' : 'No se pudo guardar: ' + error.message); return }
    alTerminar()
    cargar()
  }
  function agregar(e) {
    e.preventDefault()
    const limpio = limpiarHandle(handle)
    if (!limpio) { setError('Ese nombre de cuenta no es válido. Tiene que ser como @cuenta.'); return }
    correr(supabase.from('aprendizaje_cuentas').insert({ handle: limpio, nota: nota.trim() || null }), () => { setHandle(''); setNota('') })
  }
  const abrir = c => { setEditando(editando?.id === c.id ? null : { ...c, nota: c.nota || '' }); setConfirmando(false); setError('') }

  return (
    <Bloque titulo="Cuentas">
      {cuentas.length === 0 && <p className="empty-state">Todavía no agregaste ninguna.</p>}
      {cuentas.map(c => (
        <div key={c.id} className="aprendizaje-fila">
          <div className="aprendizaje-linea">
            <a href={`https://x.com/${c.handle}`} target="_blank" rel="noreferrer">@{c.handle}</a>
            <button className="btn btn-sm" aria-label={`Editar @${c.handle}`} aria-expanded={editando?.id === c.id} onClick={() => abrir(c)}>{editando?.id === c.id ? 'Cerrar' : 'Editar'}</button>
          </div>
          {editando?.id !== c.id ? c.nota && <p className="hint">{c.nota}</p> : (
            <>
              <input aria-label={`Por qué sigo a @${c.handle}`} maxLength={300} value={editando.nota} disabled={ocupado} placeholder="Por qué la sigo (opcional)"
                onChange={e => setEditando({ ...editando, nota: e.target.value })} />
              {confirmando ? (
                <div className="confirm-box">
                  ¿Sacar @{c.handle}? También se borran los posts que cargaste de esta cuenta. Los resúmenes ya armados quedan.
                  <div className="actions">
                    <button className="btn btn-sm btn-danger" disabled={ocupado} onClick={() => correr(supabase.from('aprendizaje_cuentas').delete().eq('id', c.id), () => setEditando(null))}>Sí, sacar</button>
                    <button className="btn btn-sm" onClick={() => setConfirmando(false)}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <div className="aprendizaje-botones">
                  <button className="btn btn-sm btn-primary" disabled={ocupado} onClick={() => correr(supabase.from('aprendizaje_cuentas').update({ nota: editando.nota.trim() || null }).eq('id', c.id), () => setEditando(null))}>Guardar nota</button>
                  <button className="btn btn-sm btn-danger" disabled={ocupado} onClick={() => setConfirmando(true)}>Sacar</button>
                </div>
              )}
            </>
          )}
        </div>
      ))}
      <form onSubmit={agregar} className="aprendizaje-form">
        <input aria-label="Cuenta de X" value={handle} disabled={ocupado} placeholder="@cuenta" onChange={e => setHandle(e.target.value)} />
        <input aria-label="Por qué la sigo" maxLength={300} value={nota} disabled={ocupado} placeholder="Por qué la sigo (opcional)" onChange={e => setNota(e.target.value)} />
        <button className="btn btn-sm" disabled={ocupado || !handle.trim()}>Agregar cuenta</button>
      </form>
      {error && <p className="feedback-error" role="alert">{error}</p>}
    </Bloque>
  )
}

function CargarPost({ cuentas, pendientes, cargar }) {
  const [pegado, setPegado] = useState('')
  const [cuentaId, setCuentaId] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  async function leerLink(link) {
    const { data, error } = await supabase.functions.invoke('aprendizaje', { body: { accion: 'leer_post', link } })
    if (!error) return data
    let detalle = null
    try { detalle = await error.context.json() } catch { /* se muestra el mensaje general */ }
    throw new Error(detalle?.error || 'No pude leer ese link. Pegá también el texto del post y lo guardo igual.')
  }

  // Con el link solo, se trae el texto de X. Con texto pegado no hace falta leer nada: se guarda tal cual.
  async function guardar(e) {
    e.preventDefault()
    if (ocupado) return
    setOcupado(true); setError(''); setAviso('')
    try {
      const { link, texto } = leerPegado(pegado)
      const leido = link && !texto ? await leerLink(link.url) : null
      const autor = leido?.handle ?? link?.handle
      const cuenta = autor ? cuentas.find(c => c.handle.toLowerCase() === autor.toLowerCase()) : cuentas.find(c => c.id === cuentaId)
      if (!cuenta) throw new Error(autor ? `Ese post es de @${autor}, que no está en tus cuentas. Agregala y volvé a guardar.` : 'Elegí de qué cuenta es.')
      const { error } = await supabase.from('aprendizaje_posts').insert({ cuenta_id: cuenta.id, url: leido?.url ?? link?.url ?? null, texto: leido?.texto ?? texto })
      if (error) throw new Error(error.code === DUPLICADO ? 'Ese post ya lo habías guardado.' : 'No se pudo guardar: ' + error.message)
      setPegado('')
      setAviso(leido?.cortado ? 'Guardado, pero X solo me dio el principio. Si lo querés entero, quitalo y pegá el link con el texto.' : `Guardado en @${cuenta.handle}.`)
      cargar()
    } catch (e) { setError(e.message) } finally { setOcupado(false) }
  }

  async function quitar(id) {
    setError(''); setAviso('')
    const { error } = await supabase.from('aprendizaje_posts').delete().eq('id', id)
    if (error) { setError('No se pudo quitar: ' + error.message); return }
    cargar()
  }

  const { link, texto } = leerPegado(pegado)
  const pideCuenta = texto && !link?.handle
  return (
    <Bloque titulo="Cargar un post">
      <form onSubmit={guardar} className="aprendizaje-form">
        <textarea aria-label="Link o texto del post" rows={4} maxLength={20000} value={pegado} disabled={ocupado} placeholder="Pegá el link o el texto" onChange={e => setPegado(e.target.value)} />
        {pideCuenta && (
          <select aria-label="De qué cuenta es" value={cuentaId} disabled={ocupado} onChange={e => setCuentaId(e.target.value)}>
            <option value="">¿De qué cuenta es?</option>
            {cuentas.map(c => <option key={c.id} value={c.id}>@{c.handle}</option>)}
          </select>
        )}
        <p className="hint">Con el link alcanza para un post. Si es un hilo, pegá también el texto.</p>
        <button className="btn btn-sm btn-primary" disabled={ocupado || !pegado.trim() || (pideCuenta && !cuentaId)}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </form>
      {error && <p className="feedback-error" role="alert">{error}</p>}
      {aviso && <p className="feedback-ok" role="status">{aviso}</p>}
      {pendientes.length > 0 && <h3 className="aprendizaje-repaso">Para el próximo resumen</h3>}
      {pendientes.map(p => (
        <div key={p.id} className="aprendizaje-linea aprendizaje-fila">
          <span className="list-main" title={p.texto}>@{p.cuenta?.handle} · {p.texto}</span>
          <button className="btn btn-sm" aria-label={`Quitar el post de @${p.cuenta?.handle}`} onClick={() => quitar(p.id)}>Quitar</button>
        </div>
      ))}
    </Bloque>
  )
}

export default function Aprendizaje() {
  const [datos, setDatos] = useState({ cuentas: [], resumenes: [], pendientes: [] })
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  async function cargar() {
    const [cuentas, resumenes, pendientes] = await Promise.all([
      supabase.from('aprendizaje_cuentas').select('id,handle,nota').order('created_at').order('handle'),
      supabase.from('aprendizaje_resumenes').select('id,semana,ideas,preguntas').order('semana', { ascending: false }),
      supabase.from('aprendizaje_posts').select('id,texto,cuenta:aprendizaje_cuentas(handle)').is('resumen_id', null).order('created_at', { ascending: false }),
    ])
    setCargando(false)
    const falla = cuentas.error || resumenes.error || pendientes.error
    if (falla) { setError('No se pudo cargar Aprendizaje: ' + falla.message); return }
    setError('')
    setDatos({ cuentas: cuentas.data, resumenes: resumenes.data, pendientes: pendientes.data })
  }
  useEffect(() => { cargar() }, [])

  const { cuentas, resumenes, pendientes } = datos
  const [ultimo, ...anteriores] = resumenes
  return (
    <div>
      <CabeceraPantalla titulo="Aprendizaje" cargando={cargando}
        subtitulo="Lo más importante de las cuentas de X que seguís. El resumen se arma los domingos a las 10."
        cifras={[{ valor: cuentas.length, etiqueta: 'cuentas' }, { valor: pendientes.length, etiqueta: 'posts para el próximo' }]} />
      {error && <p role="alert" className="feedback-error">{error}</p>}
      {cargando ? <p className="empty-state">Cargando…</p> : (
        <Bloques disposicion="principal">
          <div className="aprendizaje-columna">
            <Bloque titulo="Resumen de la semana" accion={ultimo && <span className="bloque-nota">{textoSemana(ultimo.semana)}</span>}>
              {ultimo ? <Resumen resumen={ultimo} /> : <p className="empty-state">Todavía no hay resumen. Cargá los posts que te interesen y el domingo a las 10 se arma solo.</p>}
            </Bloque>
            <Bloque titulo="Semanas anteriores">
              {anteriores.length === 0 && <p className="empty-state">Acá van a quedar los resúmenes de las semanas que pasaron.</p>}
              {anteriores.map(r => (
                <details key={r.id} className="aprendizaje-fila">
                  <summary>{textoSemana(r.semana)}</summary>
                  <Resumen resumen={r} />
                </details>
              ))}
            </Bloque>
          </div>
          <div className="aprendizaje-columna">
            <CargarPost cuentas={cuentas} pendientes={pendientes} cargar={cargar} />
            <Cuentas cuentas={cuentas} cargar={cargar} />
          </div>
        </Bloques>
      )}
    </div>
  )
}
