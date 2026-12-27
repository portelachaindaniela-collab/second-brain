import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { LogoRed } from './logos.jsx'
import { hoyIso, fechaLarga } from './fechas.js'
import { ESTADOS, NOMBRE_RED, estadoVisible } from './pipeline.js'
import { medir, postsDeX, captionDe, partesYoutube, recorte } from './edicion.mjs'
import AdjuntosPieza from './AdjuntosPieza.jsx'
import { pesoLegible } from './adjuntos.mjs'

// Mesa de trabajo: el texto de cada red del día en un editor simple y, al lado, cómo se ve en cada red mientras se
// escribe. El asistente puede proponer una versión; entra al editor solo si la dueña la usa, y se guarda al tocar
// Guardar o Aprobar.
const CAMPOS = 'id,calendario_id,fecha,red,texto,estado,assets,assets_texto,adjuntos,url_publicada,error_publicacion,formato:contenido->>formato'
const NOMBRE = 'Daniela Portela Chain'
const USUARIO = 'danielachain'
const PEDIDOS = {
  linkedin: ['Mejorá la primera línea', 'Hacelo más corto', 'Más directo'],
  x: ['Adaptalo a X', 'Armalo como hilo', 'Dejalo en un solo post'],
  instagram: ['Mejorá el caption', 'Hacelo más corto'],
  youtube: ['Mejorá el título', 'Acortá la descripción', 'Ordená mejor el guion'],
}

const redesDelDia = d => d.redes.filter(r => r !== 'instagram' || d.formato_instagram !== 'ninguno')

// La publicación que se abre: la pedida (desde el Calendario), si no la de hoy, si no la próxima. Un día puede
// tener varias publicaciones, así que se elige por id.
function diaInicial(dias, foco) {
  if (foco?.calendarioId && dias.some(d => d.id === foco.calendarioId)) return foco.calendarioId
  if (foco?.fecha && dias.some(d => d.fecha === foco.fecha)) return dias.find(d => d.fecha === foco.fecha).id
  const hoy = hoyIso()
  return (dias.find(d => d.fecha >= hoy) || dias.at(-1))?.id ?? null
}

async function pedirVersion(body) {
  const { data, error } = await supabase.functions.invoke('up-asistente', { body: { redactar: body } })
  let r = data
  if (error?.context) { try { r = await error.context.json() } catch { /* queda el error genérico */ } }
  if (error || r?.error) return { error: r?.error || 'El asistente no respondió. Probá de nuevo.' }
  return r
}

function Contador({ red, texto }) {
  const m = medir(red, texto)
  const detalle = red === 'x' && m.posts.length > 1 ? ` · hilo de ${m.posts.length}` : ''
  if (red === 'youtube') return <span className={m.excede ? 'excede' : ''}>YouTube · título <b>{m.titulo}</b>/100 · descripción <b>{m.usados}</b>/{m.limite}</span>
  return <span className={m.excede ? 'excede' : ''}>{NOMBRE_RED[red]} <b>{m.usados}</b>/{m.limite}{red === 'x' && m.posts.length > 1 ? ' por post' : ''}{detalle}</span>
}

function Avatar() { return <span className="up-sim-avatar" aria-hidden="true">DP</span> }

// Cómo se ve en cada red. Es una simulación: la tipografía y el corte del «ver más» son aproximados.
// Lo adjunto, como se ve debajo del texto: el documento como tarjeta, las imágenes en grilla.
function MediaSim({ adjuntos = [], urls = {} }) {
  if (!adjuntos.length) return null
  const doc = adjuntos.find(a => a.tipo === 'documento')
  if (doc) return <div className="up-sim-doc"><b>{doc.nombre.replace(/\.[^.]+$/, '')}</b><small>{doc.nombre.split('.').pop().toUpperCase()} · {pesoLegible(doc.bytes)} · se desliza como carrusel</small></div>
  const imgs = adjuntos.filter(a => a.tipo === 'imagen')
  return (
    <div className={`up-sim-imgs n${Math.min(imgs.length, 4)}`}>
      {imgs.slice(0, 4).map((a, i) => (
        <span key={a.ruta} style={urls[a.ruta] ? { backgroundImage: `url("${urls[a.ruta]}")` } : undefined}>
          {i === 3 && imgs.length > 4 && <b>+{imgs.length - 4}</b>}
        </span>
      ))}
    </div>
  )
}

function Simulacion({ red, texto, pieza, urls }) {
  const [abierto, setAbierto] = useState(false)
  const [placa, setPlaca] = useState(0)
  const vacio = !texto.trim()
  if (red === 'linkedin') {
    const r = recorte(texto, 210)
    return (
      <article className="up-sim up-sim-in">
        <header><Avatar /><div><b>{NOMBRE}</b><small>Ahora · público</small></div><LogoRed red="linkedin" /></header>
        {vacio ? <p className="up-sim-vacio">Todavía no hay texto para LinkedIn.</p> : (
          <p className="up-sim-texto">{abierto || !r.cortado ? texto.trim() : r.visible}{r.cortado && !abierto && <>… <button className="up-sim-mas" onClick={() => setAbierto(true)}>ver más</button></>}</p>
        )}
        <MediaSim adjuntos={pieza?.adjuntos} urls={urls} />
        <footer><span>Recomendar</span><span>Comentar</span><span>Compartir</span></footer>
      </article>
    )
  }
  if (red === 'x') {
    const posts = postsDeX(texto)
    return (
      <article className="up-sim up-sim-x">
        {vacio ? <><header><Avatar /><div><b>{NOMBRE}</b> <small>@{USUARIO}</small></div><LogoRed red="x" /></header><p className="up-sim-vacio">Todavía no hay texto para X.</p></> : posts.map((p, i) => {
          const m = medir('x', p)
          return (
            <div key={i} className={`up-sim-tuit${i < posts.length - 1 ? ' sigue' : ''}`}>
              <Avatar />
              <div>
                <div className="up-sim-tuit-cab"><b>{NOMBRE}</b> <small>@{USUARIO} · ahora</small>{i === 0 && <LogoRed red="x" />}</div>
                <p className="up-sim-texto">{p}</p>
                {m.excede && <small className="up-sim-excede">{m.usados}/280: X no lo deja publicar así.</small>}
              </div>
            </div>
          )
        })}
        {!vacio && <MediaSim adjuntos={pieza?.adjuntos} urls={urls} />}
      </article>
    )
  }
  if (red === 'youtube') {
    const { titulo, descripcion, guion } = partesYoutube(texto)
    const r = recorte(descripcion, 160)
    return (
      <article className="up-sim up-sim-yt">
        <div className="up-sim-yt-video"><LogoRed red="youtube" /><span>Tu video</span></div>
        {vacio ? <p className="up-sim-vacio">Todavía no hay texto para YouTube.</p> : (
          <>
            <h4 className="up-sim-yt-titulo">{titulo || 'Sin título todavía'}</h4>
            <header><Avatar /><div><b>{NOMBRE}</b></div></header>
            <p className="up-sim-texto">{abierto || !r.cortado ? descripcion : r.visible}{r.cortado && !abierto && <>… <button className="up-sim-mas" onClick={() => setAbierto(true)}>más</button></>}</p>
            {guion && <details className="up-sim-yt-guion"><summary>Guion (no se publica)</summary><p>{guion}</p></details>}
          </>
        )}
      </article>
    )
  }
  // Instagram: las placas reales cuando el diseñador ya las armó con este mismo texto.
  const placas = pieza?.assets?.length && pieza.assets_texto === texto ? pieza.assets : []
  const caption = captionDe(texto)
  const r = recorte(caption, 125)
  const formato = pieza?.formato || 'carrusel'
  return (
    <article className="up-sim up-sim-ig">
      <header><Avatar /><div><b>{USUARIO}</b></div><LogoRed red="instagram" /></header>
      <div className="up-sim-foto">
        {placas.length && /\.mp4$/i.test(placas[0]) ? <video src={placas[0]} controls playsInline preload="metadata" /> : placas.length ? (
          <>
            <img src={placas[placa] || placas[0]} alt={`Placa ${placa + 1} de ${placas.length}`} />
            {placas.length > 1 && (
              <div className="up-sim-pasar">
                <button disabled={placa === 0} onClick={() => setPlaca(placa - 1)} aria-label="Placa anterior">‹</button>
                <span>{placa + 1}/{placas.length}</span>
                <button disabled={placa >= placas.length - 1} onClick={() => setPlaca(placa + 1)} aria-label="Placa siguiente">›</button>
              </div>
            )}
          </>
        ) : <p>{formato === 'reel' ? 'Reel: el diseñador arma el video unos minutos después de guardar este texto.' : vacio ? 'Sin placas todavía.' : 'Las placas se arman unos minutos después de guardar este texto.'}</p>}
      </div>
      <MediaSim adjuntos={pieza?.adjuntos} urls={urls} />
      {vacio ? <p className="up-sim-vacio">Todavía no hay texto para Instagram.</p> : (
        <p className="up-sim-texto"><b>{USUARIO}</b> {abierto || !r.cortado ? caption : r.visible}{r.cortado && !abierto && <>… <button className="up-sim-mas" onClick={() => setAbierto(true)}>más</button></>}</p>
      )}
    </article>
  )
}

export default function Mesa({ foco }) {
  const [dias, setDias] = useState(null)
  const [pubId, setPubId] = useState(null)
  const [piezas, setPiezas] = useState([])
  const [textos, setTextos] = useState({})
  const [red, setRed] = useState(foco?.red || 'linkedin')
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState(null) // { tipo: 'ok' | 'error', texto }
  const [pidiendo, setPidiendo] = useState(false)
  const [pedido, setPedido] = useState('')
  const [propuesta, setPropuesta] = useState(null)
  const [miniaturas, setMiniaturas] = useState({}) // red → { ruta: link firmado } para ver las imágenes adjuntas
  // En la lista de días: lo que viene y las últimas dos semanas.
  const [desde] = useState(() => new Date(Date.now() - 14 * 86_400_000).toLocaleDateString('en-CA'))

  useEffect(() => {
    supabase.from('up_calendario').select('id,fecha,tema_dia,tema_instagram,redes,formato_instagram,salteado').eq('salteado', false).order('fecha').order('created_at')
      .then(({ data, error }) => {
        if (error) { setAviso({ tipo: 'error', texto: 'No se pudo cargar el calendario: ' + error.message }); setDias([]); return }
        setDias(data || [])
        setPubId(diaInicial(data || [], foco))
      })
  }, [foco])

  const cargarDia = useCallback(async id => {
    const { data, error } = await supabase.from('up_piezas').select(CAMPOS).eq('calendario_id', id)
    if (error) { setAviso({ tipo: 'error', texto: 'No se pudo cargar el día: ' + error.message }); return }
    setPiezas(data || [])
    setTextos(Object.fromEntries((data || []).map(p => [p.red, p.texto || ''])))
  }, [])

  useEffect(() => { if (pubId) cargarDia(pubId) }, [pubId, cargarDia])

  if (!dias) return <p className="up-vacio">Cargando…</p>
  const dia = dias.find(d => d.id === pubId)
  if (!dia) return <p className="up-vacio">No hay días en el calendario. Cargá una idea en Calendario y escribila acá.</p>

  const redes = redesDelDia(dia)
  const activa = redes.includes(red) ? red : redes[0]
  const pieza = r => piezas.find(p => p.red === r)
  const texto = textos[activa] ?? ''
  const actual = pieza(activa)
  const publicada = actual?.estado === 'publicado'
  const sinGuardar = r => (textos[r] ?? '') !== (pieza(r)?.texto || '')
  const opciones = dias.filter(d => d.fecha >= desde || d.id === pubId)

  function cambiarDia(id) {
    if (redes.some(sinGuardar) && !window.confirm('Hay cambios sin guardar. ¿Cambiar de publicación igual?')) return
    setPubId(id); setPropuesta(null); setPidiendo(false); setAviso(null)
  }

  // Adjuntar se puede antes de escribir: si la red todavía no tiene pieza, se crea vacía.
  async function asegurarPieza() {
    if (actual) return actual
    const { data, error } = await supabase.from('up_piezas').insert({ fecha: dia.fecha, red: activa, calendario_id: dia.id, contenido: activa === 'instagram' ? { formato: dia.formato_instagram } : null }).select(CAMPOS).single()
    if (error) throw new Error('No se pudo preparar la publicación: ' + error.message)
    setPiezas(ps => [...ps, data])
    return data
  }

  function escribir(valor) { setTextos(t => ({ ...t, [activa]: valor })); setAviso(null) }

  async function guardar(aprobar) {
    const limpio = texto.trim()
    if (!limpio) return
    setOcupado(aprobar ? 'aprobar' : 'guardar'); setAviso(null)
    const estado = aprobar || actual?.estado === 'aprobado' ? 'aprobado' : 'pendiente'
    const cambios = { texto: limpio, estado, problemas: null, motivo_revision: null, error_publicacion: null }
    const { data, error } = actual
      ? await supabase.from('up_piezas').update(cambios).eq('id', actual.id).select(CAMPOS).single()
      : await supabase.from('up_piezas').insert({ ...cambios, fecha: dia.fecha, red: activa, calendario_id: dia.id, contenido: activa === 'instagram' ? { formato: dia.formato_instagram } : null }).select(CAMPOS).single()
    setOcupado('')
    if (error) { setAviso({ tipo: 'error', texto: 'No se pudo guardar: ' + error.message }); return }
    setPiezas(ps => [...ps.filter(p => p.id !== data.id), data])
    setTextos(t => ({ ...t, [activa]: data.texto }))
    setAviso({ tipo: 'ok', texto: aprobar ? `${NOMBRE_RED[activa]} aprobado.` : 'Guardado.' })
  }

  // Lleva el texto de esta red al editor de las otras (sin guardar), para adaptarlo desde ahí.
  function copiarATodas() {
    const otras = redes.filter(r => r !== activa && pieza(r)?.estado !== 'publicado')
    if (!otras.length) return
    if (otras.some(r => (textos[r] ?? '').trim()) && !window.confirm(`Esto reemplaza el texto de ${otras.map(r => NOMBRE_RED[r]).join(' e ')} en el editor (no se guarda hasta que toques Guardar). ¿Seguir?`)) return
    setTextos(t => ({ ...t, ...Object.fromEntries(otras.map(r => [r, texto])) }))
    setAviso({ tipo: 'ok', texto: `Copiado a ${otras.map(r => NOMBRE_RED[r]).join(' e ')}. Adaptalo en cada pestaña y guardá.` })
  }

  async function pedir(valor = pedido) {
    const p = valor.trim()
    if (!p) return
    setOcupado('asistente'); setPropuesta(null); setAviso(null)
    const r = await pedirVersion({ fecha: dia.fecha, calendario_id: dia.id, red: activa, texto, pedido: p })
    setOcupado('')
    if (r.error) { setAviso({ tipo: 'error', texto: r.error }); return }
    setPropuesta({ red: activa, texto: r.propuesta, numeros: r.numeros_sin_fuente || [] })
    setPidiendo(false); setPedido('')
  }

  function usarPropuesta() {
    setTextos(t => ({ ...t, [propuesta.red]: propuesta.texto }))
    setRed(propuesta.red); setPropuesta(null)
    setAviso({ tipo: 'ok', texto: 'La versión del asistente está en el editor. Revisala y guardá.' })
  }

  return (
    <div className="up-mesa">
      <section className="up-mesa-trabajo">
        <div className="up-mesa-barra">
          <select className="up-campo up-mesa-dia" value={pubId} onChange={e => cambiarDia(e.target.value)} aria-label="Publicación">
            {opciones.map(d => <option key={d.id} value={d.id}>{fechaLarga(d.fecha)} · {d.tema_dia}</option>)}
          </select>
          <div className="up-mesa-redes" role="tablist">
            {redes.map(r => (
              <button key={r} role="tab" aria-selected={r === activa} className={r === activa ? 'on' : ''} onClick={() => { setRed(r); setAviso(null) }}>
                <LogoRed red={r} />{NOMBRE_RED[r]}{sinGuardar(r) && <i title="Sin guardar" />}
              </button>
            ))}
          </div>
        </div>

        <div className="up-mesa-hoja">
          <div className="up-mesa-hoja-cab">
            <h3>{activa === 'instagram' && dia.tema_instagram ? dia.tema_instagram : dia.tema_dia}</h3>
            {actual && <span className={`up-estado e-${estadoVisible(actual)}`}>{ESTADOS[estadoVisible(actual)]}</span>}
          </div>
          {!publicada && !pidiendo && !propuesta && <button className="up-btn up-mesa-pedir" disabled={!!ocupado} onClick={() => setPidiendo(true)}>✦ Pedirle al asistente</button>}
          <textarea className="up-mesa-texto" value={texto} onChange={e => escribir(e.target.value)} readOnly={publicada}
            placeholder={activa === 'x' ? 'Escribí el post. Para un hilo: «1/ …», una línea en blanco, «2/ …»' : activa === 'instagram' && dia.formato_instagram === 'carrusel' ? 'Placa 1. …\nPlaca 2. …\nCaption:\nEl texto de abajo de la foto' : activa === 'youtube' ? 'Título: …\n\nDescripción:\n…\n\nGuion:\n1. …' : 'Escribí el post…'}
            aria-label={`Texto de ${NOMBRE_RED[activa]}`} />
          <div className="up-mesa-pie">
            <span>{publicada ? 'Ya está publicado: no se edita.' : sinGuardar(activa) ? 'sin guardar' : actual ? 'guardado' : 'sin borrador'}</span>
            <div className="up-mesa-cuenta">{redes.map(r => <Contador key={r} red={r} texto={textos[r] ?? ''} />)}</div>
          </div>
        </div>

        <AdjuntosPieza key={`${pubId}-${activa}`} red={activa} pieza={actual} campos={CAMPOS} editable={!publicada} asegurarPieza={asegurarPieza}
          alCambiar={p => setPiezas(ps => [...ps.filter(x => x.id !== p.id), p])} alVer={(r, urls) => setMiniaturas(m => ({ ...m, [r]: urls }))} />

        {!publicada && (pidiendo ? (
          <form className="up-mesa-pedido" onSubmit={e => { e.preventDefault(); pedir() }}>
            <div className="up-mono-k">¿Qué hago con el texto de {NOMBRE_RED[activa]}?</div>
            <div className="up-mesa-chips">{PEDIDOS[activa].map(p => <button type="button" key={p} className="up-btn" disabled={!!ocupado} onClick={() => pedir(p)}>{p}</button>)}</div>
            <div className="up-mesa-pedido-fila">
              <input className="up-campo" value={pedido} onChange={e => setPedido(e.target.value)} placeholder="O escribí el pedido…" aria-label="Pedido para el asistente" />
              <button type="button" className="up-btn" onClick={() => setPidiendo(false)}>Cancelar</button>
              <button type="submit" className="up-btn up-btn-p" disabled={!!ocupado || !pedido.trim()}>{ocupado === 'asistente' ? 'Escribiendo…' : 'Pedir'}</button>
            </div>
            {ocupado === 'asistente' && <p className="up-mono-k">el asistente está escribiendo…</p>}
          </form>
        ) : propuesta ? (
          <div className="up-mesa-propuesta">
            <div className="up-mono-k">✦ Asistente · versión para {NOMBRE_RED[propuesta.red]}</div>
            <p>{propuesta.texto}</p>
            {propuesta.numeros.length > 0 && <p className="up-aviso-nota up-aviso-error">Ojo: {propuesta.numeros.join(', ')} no {propuesta.numeros.length === 1 ? 'está' : 'están'} en tu texto ni en la Ficha. Revisalo antes de usarla.</p>}
            <div className="up-acciones up-acciones-izq">
              <button className="up-btn" onClick={() => setPropuesta(null)}>Descartar</button>
              <button className="up-btn" onClick={() => { setPropuesta(null); setPidiendo(true) }}>Pedir otra</button>
              <button className="up-btn up-btn-p" onClick={usarPropuesta}>Usar esta versión</button>
            </div>
          </div>
        ) : null)}

        {aviso && <p role={aviso.tipo === 'error' ? 'alert' : 'status'} className={`up-aviso-nota ${aviso.tipo === 'error' ? 'up-aviso-error' : 'up-aviso-ok'}`}>{aviso.texto}</p>}

        {!publicada && (
          <div className="up-mesa-acciones">
            {redes.length > 1 && <button className="up-btn" disabled={!!ocupado || !texto.trim()} onClick={copiarATodas}>Copiar a las otras redes</button>}
            <button className="up-btn" disabled={!!ocupado || !texto.trim() || !sinGuardar(activa)} onClick={() => guardar(false)}>{ocupado === 'guardar' ? 'Guardando…' : 'Guardar'}</button>
            {actual?.estado !== 'aprobado' || sinGuardar(activa)
              ? <button className="up-btn up-btn-p" disabled={!!ocupado || !texto.trim() || medir(activa, texto).excede} onClick={() => guardar(true)}>{ocupado === 'aprobar' ? 'Aprobando…' : `Aprobar ${NOMBRE_RED[activa]}`}</button>
              : null}
          </div>
        )}
        {publicada && actual.url_publicada && <p className="up-aviso-nota up-aviso-ok">Publicado. <a href={actual.url_publicada} target="_blank" rel="noreferrer">Ver en {NOMBRE_RED[activa]}</a></p>}
      </section>

      <aside className="up-mesa-sim" aria-label="Simulación">
        <div className="up-mono-k up-mesa-sim-cab">Simulación · cómo se ve en cada red<span>en vivo</span></div>
        {redes.map(r => <Simulacion key={`${pubId}-${r}`} red={r} texto={textos[r] ?? ''} pieza={pieza(r)} urls={miniaturas[r]} />)}
      </aside>
    </div>
  )
}
