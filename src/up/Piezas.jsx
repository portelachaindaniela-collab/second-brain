import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { PLAN, NOMBRE_PILAR, NOMBRE_VARIANTE, PROYECTOS, mezcla, desvios, vistaDe, cortar, CORTE_LINKEDIN, CORTE_CAPTION, ordenarVariantes, planDeEnvio, tipoDeArchivo, mananaIso, estadoMaterial, fechaHoja, detalleHoja } from './piezas.mjs'

// Piezas: de un material (PDF, texto o link) el editor propone piezas; de cada pieza salen sus variantes por red.
// Las variantes aprobadas pasan al calendario y siguen el flujo de siempre en Esta semana.
const BUCKET = 'up-materiales'
const dos = n => String(n).padStart(2, '0')

async function editor(body) {
  const { data, error } = await supabase.functions.invoke('up-editor', { body })
  if (error) {
    const detalle = await error.context?.json?.().catch(() => null)
    return detalle?.error || error.message
  }
  return data?.error || null
}

function MaterialNuevo({ abrir, alCambiar }) {
  const [archivo, setArchivo] = useState(null)
  const [link, setLink] = useState('')
  const [titulo, setTitulo] = useState('')
  const [proyecto, setProyecto] = useState('pdg')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [arrastrando, setArrastrando] = useState(false)

  function elegirArchivo(f) {
    if (!f) return
    if (!tipoDeArchivo(f.name)) { setAviso('Por ahora leo PDF y texto (.txt, .md). Un Word o un Google Doc exportalo como PDF.'); return }
    setArchivo(f); setAviso('')
    if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, ''))
  }

  async function leer() {
    setOcupado(true); setAviso('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      let fila
      if (archivo) {
        const ruta = `${user.id}/${Date.now()}-${archivo.name.replace(/[^\w.-]+/g, '_')}`
        const { error } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type || undefined, upsert: false })
        if (error) throw new Error('No se pudo subir el archivo: ' + error.message)
        fila = { titulo: titulo.trim() || archivo.name, tipo: tipoDeArchivo(archivo.name), origen: ruta }
      } else {
        fila = { titulo: titulo.trim() || link.trim(), tipo: 'link', origen: link.trim() }
      }
      const { data, error } = await supabase.from('up_materiales').insert({ ...fila, proyecto: proyecto || null }).select().single()
      if (error) throw new Error(error.message)
      setArchivo(null); setLink(''); setTitulo('')
      alCambiar()
      const e = await editor({ accion: 'leer', material_id: data.id })
      if (e) throw new Error(e)
      alCambiar()
      abrir(data.id)
    } catch (e) {
      setAviso(e.message)
      alCambiar()
    }
    setOcupado(false)
  }

  return (
    <section className="up-pz">
      <div className="up-pz-ante">Material nuevo</div>
      <h2 className="up-pz-tit">De un material, todas sus piezas</h2>
      <p className="up-pz-bajada">Al tocar «Leer material» se arma su hoja abajo, al lado de las otras, y se abre sola cuando el editor termina.</p>
      <div className="up-pz-form">
        <label
          className={'up-pz-soltar' + (arrastrando ? ' on' : '')}
          onDragOver={e => { e.preventDefault(); setArrastrando(true) }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={e => { e.preventDefault(); setArrastrando(false); elegirArchivo(e.dataTransfer.files?.[0]) }}
        >
          <input type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden onChange={e => elegirArchivo(e.target.files?.[0])} />
          <div className="up-pz-soltar-1">{archivo ? archivo.name : 'Arrastrá un PDF o un documento'}</div>
          <div className="up-pz-soltar-2">{archivo ? 'Tocá para cambiarlo' : 'o pegá un link (un repositorio, una página, un Google Doc)'}</div>
        </label>
        <label className="up-pz-lab" htmlFor="pz-link">Link</label>
        <input id="pz-link" className="up-pz-input" type="text" placeholder="https://…" value={link} disabled={Boolean(archivo)} onChange={e => setLink(e.target.value)} />
        <label className="up-pz-lab" htmlFor="pz-tit">Nombre del material (es el nombre de la hoja)</label>
        <input id="pz-tit" className="up-pz-input" type="text" placeholder="Ebook Point Data Global · 2.ª edición" value={titulo} onChange={e => setTitulo(e.target.value)} />
        <label className="up-pz-lab" htmlFor="pz-proy">¿De qué proyecto es? (para chequear los datos)</label>
        <select id="pz-proy" className="up-pz-input" value={proyecto} onChange={e => setProyecto(e.target.value)}>
          {PROYECTOS.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
        </select>
        {aviso && <div className="up-error">{aviso}</div>}
        <div className="up-pz-acc">
          <button className="up-btn up-btn-p" disabled={ocupado || (!archivo && !link.trim())} onClick={leer}>{ocupado ? 'Leyendo…' : 'Leer material'}</button>
        </div>
        <p className="up-pz-nota">El editor anota de qué parte sale cada pieza. Si un dato se puede chequear en la base del proyecto, lo chequea y usa el número actualizado; si no, lo marca como «sale del material».</p>
      </div>
    </section>
  )
}

function ListaPiezas({ material, piezas, abrirPieza, alCambiar }) {
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState('')
  const elegidas = piezas.filter(p => p.elegida)
  const lejos = desvios(elegidas)
  const estado = estadoMaterial(material)

  async function elegir(p) {
    const { error } = await supabase.from('up_piezas_madre').update({ elegida: !p.elegida }).eq('id', p.id)
    if (error) setAviso('No se pudo guardar: ' + error.message)
    alCambiar()
  }
  async function volverALeer() {
    setOcupado('releer'); setAviso('')
    const e = await editor({ accion: 'leer', material_id: material.id })
    if (e) setAviso(e)
    setOcupado(''); alCambiar()
  }
  async function pedirOtras() {
    setOcupado('otras'); setAviso('')
    const e = await editor({ accion: 'leer', material_id: material.id, excluir: piezas.map(p => p.titulo) })
    if (e) setAviso(e)
    setOcupado(''); alCambiar()
  }
  async function armar() {
    setOcupado('armar'); setAviso('')
    const errores = []
    let primera = null
    for (const [i, p] of elegidas.entries()) {
      setOcupado(`armar ${i + 1}/${elegidas.length}`)
      const e = await editor({ accion: 'armar', pieza_id: p.id })
      if (e) errores.push(`${p.titulo}: ${e}`)
      else primera ??= p.id
      alCambiar()
    }
    setOcupado('')
    // Al terminar se abre la primera pieza armada, con sus variantes para revisar y aprobar.
    if (primera) abrirPieza(primera)
    else if (errores.length) setAviso(errores.join(' · '))
  }

  return (
    <section className="up-pz">
      <div className="up-pz-ante">{material.titulo} · subido el {fechaHoja(material.created_at)}</div>
      {estado === 'leyendo' && <div className="up-aviso-nota">El editor está leyendo el material. Con un PDF largo tarda uno o dos minutos; esta pantalla se actualiza sola.</div>}
      {(estado === 'cortado' || estado === 'error') && (
        <div className="up-aviso-nota up-aviso-error">
          {estado === 'cortado' ? 'La lectura se cortó antes de terminar.' : `No se pudo leer: ${material.error}`}{' '}
          <button className="up-btn" disabled={Boolean(ocupado)} onClick={volverALeer}>{ocupado === 'releer' ? 'Leyendo…' : 'Volver a leer'}</button>
        </div>
      )}
      <h2 className="up-pz-tit">{piezas.length ? `El editor propone ${piezas.length} piezas` : estado === 'leyendo' ? 'Leyendo el material…' : 'Todavía no hay piezas'}</h2>
      <p className="up-pz-bajada">Elegí cuáles armar. Cada una dice de qué parte del material sale y si su dato está chequeado. Tocá el título para ver sus variantes.</p>
      <div className={'up-aviso-nota' + (lejos.length ? '' : ' up-aviso-ok')}>
        <b>Mezcla contra el plan de marketing:</b> de las {elegidas.length} elegidas, {mezcla(elegidas)}. El plan pide {Object.entries(PLAN).map(([k, n]) => `${NOMBRE_PILAR[k].toLowerCase()} ${n}%`).join(' · ')}.
      </div>
      <div className="up-pz-filete up-pz-filete-alto">Piezas propuestas<span>{elegidas.length} elegidas</span></div>
      {piezas.map(p => (
        <div key={p.id} className="up-pz-pieza">
          <div className="up-pz-num2">{dos(p.orden)}</div>
          <div>
            <button className="up-pz-fila" onClick={() => abrirPieza(p.id)}>{p.titulo}</button>
            <div className="up-pz-meta">
              {NOMBRE_PILAR[p.pilar]}{p.fuente && ` · ${p.fuente}`} · <span className={p.chequeo ? 'e-aprobado' : ''}>{p.chequeo ? 'dato chequeado' : 'sale del material'}</span>
              {p.estado === 'armando' && ' · armando variantes…'}{p.estado === 'lista' && ` · ${p.variantes} variantes`}{p.estado === 'error' && <span className="e-error"> · {p.error}</span>}
            </div>
          </div>
          <div><div className="up-pz-dato">{p.dato || '—'}</div><div className="up-pz-dato-lab">{p.dato_detalle}</div></div>
          <div className="up-pz-der">
            {p.variantes > 0 && <button className="up-btn" onClick={() => abrirPieza(p.id)}>Ver variantes</button>}
            <button className={'up-btn' + (p.elegida ? ' up-btn-p' : '')} aria-pressed={p.elegida} onClick={() => elegir(p)}>{p.elegida ? 'Elegida' : 'Elegir'}</button>
          </div>
        </div>
      ))}
      {aviso && <div className="up-error">{aviso}</div>}
      <div className="up-acciones">
        <button className="up-btn" disabled={Boolean(ocupado)} onClick={pedirOtras}>{ocupado === 'otras' ? 'Buscando…' : 'Pedir otras piezas'}</button>
        <button className="up-btn up-btn-p" disabled={Boolean(ocupado) || !elegidas.length} onClick={armar}>{ocupado.startsWith('armar') ? `Armando ${ocupado.slice(6)}…` : `Armar variantes de las ${elegidas.length} elegidas`}</button>
      </div>
    </section>
  )
}

// Cada variante se ve como en su red: el hilo de X, el carrusel de Instagram, el post de LinkedIn con su «ver más»,
// las escenas del reel en vertical y el artículo web.
const Avatar = () => <span className="up-rd-av">DP</span>

function VerMas({ texto, corte, clase }) {
  const [abierto, setAbierto] = useState(false)
  const { visible, resto } = cortar(texto, corte)
  return (
    <div className={clase}>
      {abierto || !resto ? texto : visible}
      {resto && <button className="up-rd-mas" onClick={() => setAbierto(!abierto)}>{abierto ? ' ver menos' : '… ver más'}</button>}
    </div>
  )
}

function VistaRed({ v }) {
  const d = vistaDe(v)
  const [placa, setPlaca] = useState(0)
  if (d.red === 'x') return (
    <div className="up-rd-x">
      {d.posts.map((p, i) => (
        <div key={i} className="up-rd-tw">
          <div className="up-rd-col"><Avatar />{i < d.posts.length - 1 && <span className="up-rd-hilo" />}</div>
          <div className="up-rd-tw-cuerpo">
            <div><b>Daniela Portela Chain</b> <span className="up-rd-gris">@danielachain · {i + 1}/{d.posts.length}</span></div>
            <p>{p}</p>
            <div className={'up-rd-cuenta' + (p.length > 280 ? ' mal' : '')}>{p.length}/280</div>
          </div>
        </div>
      ))}
    </div>
  )
  if (d.red === 'instagram') return (
    <div className="up-rd-ig">
      <div className="up-rd-ig-cab"><Avatar /><b>danielachain</b></div>
      <div className="up-rd-car" onScroll={e => setPlaca(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {d.placas.map((p, i) => (
          <div key={i} className="up-rd-placa"><small>{i + 1}/{d.placas.length}</small><h4>{p.titulo}</h4><p>{p.texto}</p></div>
        ))}
      </div>
      <div className="up-rd-puntos">{d.placas.map((_, i) => <i key={i} className={i === placa ? 'on' : ''} />)}</div>
      {d.caption && <VerMas clase="up-rd-ig-cap" texto={d.caption} corte={CORTE_CAPTION} />}
    </div>
  )
  if (d.red === 'video') return (
    <>
      <div className="up-rd-reel">
        {d.escenas.map((e, i) => (
          <div key={i} className="up-rd-cuadro">
            <span className="up-rd-n">Escena {i + 1}</span>
            <b>{e.texto}</b>
            {e.fondo && <span className="up-rd-fondo">Fondo: {e.fondo}</span>}
          </div>
        ))}
      </div>
      {d.caption && <div className="up-rd-reel-cap"><b>Caption:</b> {d.caption}</div>}
    </>
  )
  if (d.red === 'linkedin') return (
    <div className="up-rd-li">
      <div className="up-rd-li-cab"><Avatar /><div><b>Daniela Portela Chain</b><small>IA y automatización · Ahora</small></div></div>
      <VerMas clase="up-rd-li-texto" texto={d.texto} corte={CORTE_LINKEDIN} />
      <div className="up-rd-li-pie"><span>Recomendar</span><span>Comentar</span><span>Compartir</span></div>
    </div>
  )
  if (d.red === 'web') return (
    <div className="up-rd-web">
      <div className="up-rd-web-barra"><i /><i /><i /><span>danielaportelachain · notas</span></div>
      <div className="up-rd-web-art"><h4>{d.titulo}</h4>{d.bajada && <p className="up-rd-bajada">{d.bajada}</p>}{d.parrafos.map((p, i) => <p key={i}>{p}</p>)}</div>
    </div>
  )
  return <div className="up-rd-otra">{d.texto}</div>
}

function Variante({ v, alCambiar }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(v.texto)
  const [copiado, setCopiado] = useState(false)
  const enviada = v.estado === 'enviada'

  async function guardar(cambios) {
    await supabase.from('up_variantes').update(cambios).eq('id', v.id)
    alCambiar()
  }
  const nombre = v.red === 'otra' ? v.nombre : NOMBRE_VARIANTE[v.red]
  return (
    <article className="up-pz-var">
      <div className="up-pz-var-cab">{nombre}<span className={enviada || v.estado === 'aprobada' ? 'e-aprobado' : ''}>{enviada ? 'En el calendario' : v.estado === 'aprobada' ? 'Aprobada' : 'Borrador'}</span></div>
      {v.contenido?.formato && v.red === 'otra' && <div className="up-pz-var-formato">{v.contenido.formato}</div>}
      {editando
        ? <textarea className="up-pz-var-texto" value={texto} onChange={e => setTexto(e.target.value)} />
        : <VistaRed v={v} />}
      {v.alertas?.length > 0 && <div className="up-pz-alerta">{v.alertas.join(' ')}</div>}
      <div className="up-pz-var-acc">
        {(v.red === 'web' || v.red === 'otra') && <button className="up-btn" onClick={async () => { await navigator.clipboard.writeText(v.texto); setCopiado(true) }}>{copiado ? 'Copiado' : 'Copiar'}</button>}
        {!enviada && (editando
          ? <button className="up-btn" onClick={() => { setEditando(false); guardar({ texto, contenido: v.red === 'otra' ? v.contenido : { ...v.contenido, editado: true } }) }}>Guardar</button>
          : <button className="up-btn" onClick={() => setEditando(true)}>Editar</button>)}
        {!enviada && <button className={'up-btn' + (v.estado === 'aprobada' ? ' up-btn-p' : '')} aria-pressed={v.estado === 'aprobada'} onClick={() => guardar({ estado: v.estado === 'aprobada' ? 'borrador' : 'aprobada' })}>{v.estado === 'aprobada' ? 'Aprobada' : 'Aprobar'}</button>}
      </div>
    </article>
  )
}

// Al editar a mano, el texto manda: el contenido estructurado se rearma desde el texto en el calendario (Publicación).
function contenidoParaCalendario(v) {
  if (!v.contenido?.editado) return v.contenido
  return v.red === 'x' ? { formato: 'x' } : v.red === 'linkedin' ? { formato: 'linkedin' } : { formato: v.contenido.formato }
}

function Pieza({ material, pieza, variantes, volver, irASemana, alCambiar }) {
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState('')
  const [otra, setOtra] = useState('')
  const [fecha, setFecha] = useState(mananaIso())
  const aprobadas = variantes.filter(v => v.estado === 'aprobada')

  async function regenerar() {
    setOcupado('regenerar'); setAviso('')
    const e = await editor({ accion: 'armar', pieza_id: pieza.id })
    if (e) setAviso(e)
    setOcupado(''); alCambiar()
  }
  async function sumar() {
    setOcupado('sumar'); setAviso('')
    const e = await editor({ accion: 'variante', pieza_id: pieza.id, nombre: otra.trim() })
    if (e) setAviso(e); else setOtra('')
    setOcupado(''); alCambiar()
  }
  async function mandar() {
    setOcupado('mandar'); setAviso('')
    const { dias } = planDeEnvio(variantes, { pieza: pieza.titulo, material: material.titulo, fecha })
    try {
      for (const d of dias) {
        const { data: cal, error } = await supabase.from('up_calendario').insert(d.calendario).select('id').single()
        if (error) throw new Error(error.message)
        const filas = d.variantes.map(v => ({ calendario_id: cal.id, fecha, red: v.red === 'video' ? 'instagram' : v.red, texto: v.texto, contenido: contenidoParaCalendario(v), estado: 'aprobado' }))
        const { error: e2 } = await supabase.from('up_piezas').insert(filas)
        if (e2) throw new Error(e2.message)
        const { error: e3 } = await supabase.from('up_variantes').update({ estado: 'enviada', calendario_id: cal.id }).in('id', d.variantes.map(v => v.id))
        if (e3) throw new Error(e3.message)
      }
      alCambiar()
      if (dias.length) irASemana()
      else setAviso('Web y las otras variantes no van al calendario: copialas desde su tarjeta.')
    } catch (e) {
      setAviso('No se pudo mandar: ' + e.message)
      alCambiar()
    }
    setOcupado('')
  }

  const vs = ordenarVariantes(variantes)
  const alCalendario = aprobadas.filter(v => !['web', 'otra'].includes(v.red)).length
  return (
    <section className="up-pz">
      <button className="up-pz-volver" onClick={volver}>← Piezas de esta hoja</button>
      <div className="up-pz-ante">Pieza {dos(pieza.orden)} · {NOMBRE_PILAR[pieza.pilar]}{pieza.fuente && ` · ${pieza.fuente}`}</div>
      <div className="up-pz-pieza-cab">
        <div>
          <h2 className="up-pz-tit">{pieza.titulo}</h2>
          <p className="up-pz-bajada up-pz-bajada-chica">Una pieza, sus variantes. Cada red toma el mismo dato y lo cuenta a su manera. Aprobá las que estén listas y mandalas a Esta semana.</p>
        </div>
        <div className="up-pz-pieza-dato"><div>{pieza.dato || '—'}</div><div>{pieza.dato_detalle}</div></div>
      </div>
      <div className={'up-pz-cheq' + (pieza.chequeo ? ' e-aprobado' : '')}>
        {pieza.chequeo ? `Dato chequeado en la fuente: ${pieza.chequeo} · consultado el ${new Date(pieza.updated_at).toLocaleDateString('es-AR')}` : `Dato tomado del material${pieza.fuente ? ` (${pieza.fuente})` : ''}. No hay una base para chequearlo.`}
      </div>
      {pieza.estado === 'error' && <div className="up-aviso-nota up-aviso-error">La última vez que se armaron las variantes falló: {pieza.error}{variantes.length ? ' Abajo quedan las anteriores.' : ''} Podés tocar «Regenerar variantes».</div>}
      {!variantes.length && <div className="up-vacio">{pieza.estado === 'armando' ? 'El redactor está armando las variantes…' : 'Todavía no tiene variantes. Tocá «Armar variantes».'}</div>}
      <div className="up-pz-vars">
        {vs.map(v => <Variante key={v.id + v.updated_at} v={v} alCambiar={alCambiar} />)}
        {variantes.length > 0 && (
          <article className="up-pz-var up-pz-var-otra">
            <div className="up-pz-var-otra-1">¿Otra red?</div>
            <div className="up-pz-meta">Newsletter, Threads, un guion para YouTube largo…</div>
            <input className="up-pz-input" type="text" placeholder="Newsletter" value={otra} onChange={e => setOtra(e.target.value)} />
            <button className="up-btn" disabled={Boolean(ocupado) || !otra.trim()} onClick={sumar}>{ocupado === 'sumar' ? 'Escribiendo…' : 'Sumar variante'}</button>
          </article>
        )}
      </div>
      {aviso && <div className="up-error">{aviso}</div>}
      <div className="up-acciones up-pz-envio">
        <button className="up-btn" disabled={Boolean(ocupado)} onClick={regenerar}>{ocupado === 'regenerar' ? 'Armando…' : variantes.length ? 'Regenerar variantes' : 'Armar variantes'}</button>
        <span className="up-sp" />
        <label className="up-pz-lab" htmlFor="pz-fecha">Día</label>
        <input id="pz-fecha" className="up-pz-input up-pz-fecha" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
        <button className="up-btn up-btn-p" disabled={Boolean(ocupado) || !aprobadas.length || !fecha} onClick={mandar}>{ocupado === 'mandar' ? 'Mandando…' : `Mandar las ${alCalendario || aprobadas.length} aprobadas a Esta semana`}</button>
      </div>
    </section>
  )
}

// Las hojas de trabajo: una por material, como las de un Excel. La más nueva queda última, al lado de «Material nuevo».
function Hojas({ materiales, activa, abrir }) {
  const tira = useRef(null)
  useEffect(() => {
    tira.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activa, materiales.length])
  useEffect(() => { tira.current?.closest('.up')?.scrollTo(0, 0) }, [activa]) // cada hoja se abre desde arriba
  return (
    <nav className="up-hojas" aria-label="Hojas de trabajo">
      <div className="up-hojas-tira" ref={tira}>
        {materiales.map(m => (
          <button key={m.id} className={'up-hoja' + (m.id === activa ? ' on' : '')} aria-current={m.id === activa ? 'page' : undefined} title={m.titulo} onClick={() => abrir(m.id)}>
            <b>{m.titulo}</b>
            <small className={['error', 'cortado'].includes(estadoMaterial(m)) ? 'e-error' : ''}>{fechaHoja(m.created_at)} · {detalleHoja(m)}</small>
          </button>
        ))}
      </div>
      <button className={'up-hojas-mas' + (activa === 'nuevo' ? ' on' : '')} aria-current={activa === 'nuevo' ? 'page' : undefined} onClick={() => abrir('nuevo')}>+ Material nuevo</button>
    </nav>
  )
}

export default function Piezas({ irASemana }) {
  const [vista, setVista] = useState({ material: null, pieza: null }) // material: el id de la hoja abierta, o 'nuevo'
  const [materiales, setMateriales] = useState(null)
  const [piezas, setPiezas] = useState([])
  const [variantes, setVariantes] = useState([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const [m, p] = await Promise.all([
      supabase.from('up_materiales').select('*').order('created_at'),
      supabase.from('up_piezas_madre').select('*, up_variantes(id, red, nombre, texto, contenido, alertas, estado, updated_at)').order('orden'),
    ])
    if (m.error || p.error) { setError((m.error || p.error).message); return }
    const todas = (p.data || []).map(x => ({ ...x, variantes: x.up_variantes.length }))
    setMateriales((m.data || []).map(x => ({ ...x, propuestas: todas.filter(y => y.material_id === x.id).length })))
    // Al entrar se abre la última hoja; si todavía no hay ninguna, el formulario.
    setVista(v => (v.material ? v : { material: m.data?.at(-1)?.id ?? 'nuevo', pieza: null }))
    setPiezas(todas)
    setVariantes(todas.flatMap(x => x.up_variantes.map(v => ({ ...v, pieza_madre_id: x.id }))))
    setError('')
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // Mientras el editor trabaja (otra pestaña, o una lectura larga), se vuelve a mirar cada 10 segundos.
  const trabajando = materiales?.some(m => estadoMaterial(m) === 'leyendo') || piezas.some(p => p.estado === 'armando')
  useEffect(() => {
    if (!trabajando) return
    const t = setInterval(cargar, 10000)
    return () => clearInterval(t)
  }, [trabajando, cargar])

  if (error) return <div className="up-error">No se pudieron cargar las piezas: {error}</div>
  if (!materiales) return <div className="up-vacio">Cargando…</div>
  const material = materiales.find(m => m.id === vista.material)
  const pieza = piezas.find(p => p.id === vista.pieza)
  // Si mientras el editor trabajaba ella se fue a otra hoja, no se la saca de ahí.
  const abrirDesde = (hoja, destino) => setVista(v => (v.material === hoja ? destino : v))
  return (
    <>
      {!material && <MaterialNuevo abrir={id => abrirDesde('nuevo', { material: id, pieza: null })} alCambiar={cargar} />}
      {material && !pieza && <ListaPiezas key={material.id} material={material} piezas={piezas.filter(p => p.material_id === material.id)} abrirPieza={id => abrirDesde(material.id, { material: material.id, pieza: id })} alCambiar={cargar} />}
      {material && pieza && <Pieza key={pieza.id} material={material} pieza={pieza} variantes={variantes.filter(v => v.pieza_madre_id === pieza.id)} volver={() => setVista({ material: material.id, pieza: null })} irASemana={irASemana} alCambiar={cargar} />}
      <Hojas materiales={materiales} activa={material ? material.id : 'nuevo'} abrir={id => setVista({ material: id, pieza: null })} />
    </>
  )
}
