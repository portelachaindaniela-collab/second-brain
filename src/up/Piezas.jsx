import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { PLAN, NOMBRE_PILAR, NOMBRE_VARIANTE, PROYECTOS, mezcla, desvios, vistaDe, cortar, CORTE_LINKEDIN, CORTE_CAPTION, planDeEnvio, tipoDeArchivo, mananaIso, estadoMaterial, fechaHoja, detalleHoja } from './piezas.mjs'
import { REDES_MESA, NOMBRE_MESA, FUENTE_PROPIA, abrirMesa, modoDe, seguirTexto, escribirPropia, volverAlEditor, tieneEditor, cambiaConElTexto, avisoDeLargo, contenidoParaCalendario, piezaInicial } from './mesa.mjs'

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
      <p className="up-pz-bajada">Elegí cuáles armar. Cada una dice de qué parte del material sale y si su dato está chequeado. Tocá el título para abrir su mesa de trabajo.</p>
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
            <button className="up-btn" onClick={() => abrirPieza(p.id)}>Abrir la mesa</button>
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

function PostEntero({ texto }) {
  const { visible, resto } = cortar(texto, CORTE_LINKEDIN)
  return <div className="up-rd-li-texto">{visible}{resto && <><span className="up-ms-corte">hasta acá se ve antes del «ver más»</span>{resto}</>}</div>
}

// entero: en la mesa el post de LinkedIn se ve completo, con una marca donde queda el «ver más».
function VistaRed({ v, entero }) {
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
      {entero ? <PostEntero texto={d.texto} /> : <VerMas clase="up-rd-li-texto" texto={d.texto} corte={CORTE_LINKEDIN} />}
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

// La mesa de trabajo de una pieza: se escribe en el medio y alrededor se ve cada red. Se guarda sola al dejar de
// escribir. Lo que todavía no se guardó queda acá, por si se cambia de pieza o de pantalla en el medio.
const sinGuardar = new Map()
const fechaDia = iso => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
}
const COLUMNAS_VARIANTE = 'id, red, nombre, texto, contenido, alertas, estado, updated_at, calendario_id, up_calendario(fecha)'

// Al adaptar, el editor reescribe todo lo que no está en el calendario. Lo aprobado y lo escrito aparte se guarda antes
// y se repone después, también si se cerró la app en el medio.
const claveRespaldo = id => `up-mesa-respaldo-${id}`
async function reponer(piezaId) {
  const guardado = localStorage.getItem(claveRespaldo(piezaId))
  if (!guardado) return
  for (const { id, ...fila } of JSON.parse(guardado)) {
    const { error } = await supabase.from('up_variantes').update(fila).eq('id', id)
    if (error) throw new Error(error.message)
  }
  localStorage.removeItem(claveRespaldo(piezaId))
}

// Deja anotado que esas versiones salieron del texto del medio, así al volver a abrir la pieza se ve ese texto.
async function marcarDelEditor(piezaId) {
  const { data, error } = await supabase.from('up_variantes').select('id, contenido').eq('pieza_madre_id', piezaId).eq('nombre', '').neq('estado', 'enviada')
  if (error) throw new Error(error.message)
  await Promise.all(data.filter(v => !v.contenido?.modo).map(v => supabase.from('up_variantes').update({ contenido: { ...v.contenido, modo: modoDe(v) } }).eq('id', v.id)))
}

function TarjetaRed({ v, activa, hacer, abrirPublicacion }) {
  const [copiado, setCopiado] = useState(false)
  const modo = modoDe(v)
  const enviada = v.estado === 'enviada'
  const aprobada = v.estado === 'aprobada'
  const dia = v.up_calendario?.fecha
  const hay = Boolean(v.texto.trim())
  const aviso = enviada || aprobada ? '' : avisoDeLargo(v)
  const origen = enviada ? (dia ? `Va el ${fechaDia(dia)}` : 'Ya está en el calendario')
    : aprobada ? (v.red === 'web' ? 'No va al calendario: copiala desde acá' : 'Aprobada: ya no cambia cuando escribís')
      : { editor: 'La preparó el editor', texto: 'Sigue tu texto', propia: 'La escribiste solo para esta red' }[modo]
  return (
    <article className={'up-ms-red' + (activa ? ' on' : '')} data-red={v.red}>
      <div className="up-pz-var-cab">{NOMBRE_VARIANTE[v.red]}<span className={enviada || aprobada ? 'e-aprobado' : ''}>{enviada ? 'En el calendario' : aprobada ? 'Aprobada' : 'Borrador'}</span></div>
      <div className="up-ms-ver">{hay ? <VistaRed v={v} entero /> : <p className="up-ms-vacio">Escribí en el medio y acá ves cómo queda.</p>}</div>
      {aviso && <div className="up-pz-alerta">{aviso}</div>}
      {v.alertas?.length > 0 && <div className="up-pz-alerta">{v.alertas.join(' ')}</div>}
      <div className="up-ms-origen">{origen}</div>
      <div className="up-ms-acc">
        {enviada && dia && <button className="up-ms-link" onClick={() => abrirPublicacion(dia, v.red === 'video' ? 'instagram' : v.red, v.calendario_id)}>Abrir la publicación</button>}
        {v.red === 'web' && hay && <button className="up-ms-link" onClick={async () => { await navigator.clipboard.writeText(v.texto); setCopiado(true) }}>{copiado ? 'Copiado' : 'Copiar'}</button>}
        {v.estado === 'borrador' && <>
          {modo !== 'editor' && tieneEditor(v) && <button className="up-ms-link" onClick={() => hacer('editor', v.red)}>Volver a la del editor</button>}
          {modo === 'propia' && <button className="up-ms-link" onClick={() => hacer('texto', v.red)}>Usar el texto del medio</button>}
          {!activa && <button className="up-ms-link" onClick={() => hacer('solo', v.red)}>Escribir solo para esta</button>}
        </>}
        {!enviada && <button className={'up-btn' + (aprobada ? '' : ' up-btn-p')} disabled={!hay} aria-pressed={aprobada} onClick={() => hacer('aprobar', v.red)}>{aprobada ? 'Sacar aprobación' : 'Aprobar'}</button>}
      </div>
    </article>
  )
}

function Mesa({ material, pieza, variantes, abrirPublicacion, alCambiar }) {
  const [mesa, setMesa] = useState(() => sinGuardar.get(pieza.id)?.mesa ?? abrirMesa(pieza, variantes))
  const [para, setPara] = useState('todas')
  const [estado, setEstado] = useState('')
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState('')
  const [otra, setOtra] = useState('')
  const [fecha, setFecha] = useState(mananaIso())
  const espera = useRef(null)
  const guardando = useRef(Promise.resolve())
  const editor_ = useRef(null)
  const propia = pieza.fuente === FUENTE_PROPIA
  const filas = REDES_MESA.map(r => mesa.redes[r])
  const aprobables = filas.filter(v => v.estado === 'borrador' && v.texto.trim())
  const alCalendario = filas.filter(v => v.estado === 'aprobada' && v.red !== 'web').length

  // Guarda lo pendiente de esta pieza. Los guardados van de a uno; si algo falla, queda pendiente para el próximo.
  const guardar = useCallback(() => {
    clearTimeout(espera.current)
    const tarea = guardando.current.then(async () => {
      const p = sinGuardar.get(pieza.id)
      if (!p) return true
      const { mesa: m, redes } = p
      setEstado('Guardando…')
      const cabecera = { titulo: m.titulo.trim() || 'Pieza nueva', pilar: m.pilar, estado: 'lista', error: null, ...(p.base && { resumen: m.base }) }
      const cambiadas = [...redes].map(r => m.redes[r]).filter(v => v.id || v.texto.trim())
      const { error: e1 } = await supabase.from('up_piezas_madre').update(cabecera).eq('id', pieza.id)
      const { data, error: e2 } = e1 || !cambiadas.length ? { data: [], error: e1 } : await supabase.from('up_variantes')
        .upsert(cambiadas.map(v => ({ pieza_madre_id: pieza.id, red: v.red, nombre: '', texto: v.texto, contenido: v.contenido, alertas: v.alertas ?? [], estado: v.estado })), { onConflict: 'pieza_madre_id,red,nombre' })
        .select('id, red')
      if (e2) { setEstado('No se pudo guardar: ' + e2.message); return false }
      const ids = Object.fromEntries(data.map(x => [x.red, x.id]))
      const conIds = x => ({ ...x, redes: Object.fromEntries(Object.entries(x.redes).map(([r, v]) => [r, ids[r] ? { ...v, id: ids[r] } : v])) })
      setMesa(conIds)
      await alCambiar()
      if (sinGuardar.get(pieza.id) === p) { sinGuardar.delete(pieza.id); setEstado('Guardado') }
      else sinGuardar.set(pieza.id, { ...sinGuardar.get(pieza.id), mesa: conIds(sinGuardar.get(pieza.id).mesa) })
      return true
    })
    guardando.current = tarea.catch(() => false)
    return guardando.current
  }, [pieza.id, alCambiar])

  // Al salir de la pieza se guarda lo pendiente; si un guardado anterior falló, se reintenta al volver.
  useEffect(() => { guardar(); return () => { guardar() } }, [guardar])
  useEffect(() => {
    const avisar = e => { if (sinGuardar.has(pieza.id)) { guardar(); e.preventDefault() } }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [pieza.id, guardar])

  // Aplica un cambio, lo muestra al instante y lo guarda cuando deja de escribir.
  function cambiar(nueva, redes, { base = false, ya = false } = {}) {
    const antes = sinGuardar.get(pieza.id)
    sinGuardar.set(pieza.id, { mesa: nueva, redes: new Set([...(antes?.redes ?? []), ...redes]), base: base || Boolean(antes?.base) })
    setMesa(nueva); setEstado('Sin guardar'); setAviso('')
    clearTimeout(espera.current)
    if (ya) return guardar()
    espera.current = setTimeout(guardar, 900)
  }
  const ponerRed = (v, opciones) => cambiar({ ...mesa, redes: { ...mesa.redes, [v.red]: v } }, [v.red], opciones)

  function seguir(cambios) {
    const nueva = { ...mesa, ...cambios }
    const siguen = filas.filter(v => cambiaConElTexto(v) && ('base' in cambios || modoDe(v) === 'texto')).map(v => v.red)
    nueva.redes = { ...mesa.redes, ...Object.fromEntries(siguen.map(r => [r, seguirTexto(mesa.redes[r], nueva.base, nueva.titulo.trim())])) }
    cambiar(nueva, siguen, { base: 'base' in cambios })
  }
  function escribir(texto) {
    if (para === 'todas') seguir({ base: texto })
    else ponerRed(escribirPropia(mesa.redes[para], texto))
  }
  function elegirPara(r) { setPara(r); editor_.current?.focus() }

  function hacer(accion, red) {
    const v = mesa.redes[red]
    if (accion === 'solo') elegirPara(red)
    if (accion === 'editor') { ponerRed(volverAlEditor(v)); if (para === red) setPara('todas') }
    if (accion === 'texto') { ponerRed(seguirTexto(v, mesa.base, mesa.titulo.trim())); if (para === red) setPara('todas') }
    if (accion === 'aprobar') {
      ponerRed({ ...v, estado: v.estado === 'aprobada' ? 'borrador' : 'aprobada' }, { ya: true })
      if (para === red) setPara('todas')
    }
  }
  function aprobar() {
    if (para !== 'todas') { hacer('aprobar', para); return }
    cambiar({ ...mesa, redes: { ...mesa.redes, ...Object.fromEntries(aprobables.map(v => [v.red, { ...v, estado: 'aprobada' }])) } }, aprobables.map(v => v.red), { ya: true })
  }

  // Vuelve a leer las redes de la base, después de que las cambió el editor o el calendario.
  const recargar = useCallback(async () => {
    const { data, error } = await supabase.from('up_variantes').select(COLUMNAS_VARIANTE).eq('pieza_madre_id', pieza.id)
    if (error) throw new Error(error.message)
    sinGuardar.delete(pieza.id)
    setMesa(m => ({ ...m, redes: abrirMesa({ ...pieza, titulo: m.titulo, resumen: m.base }, data).redes }))
    setEstado('')
    alCambiar()
  }, [pieza, alCambiar])

  // Si la app se cerró mientras el editor adaptaba, se repone lo aprobado al volver a abrir la pieza.
  useEffect(() => {
    if (pieza.estado === 'armando' || !localStorage.getItem(claveRespaldo(pieza.id))) return
    reponer(pieza.id).then(recargar).catch(e => setAviso('No se pudo recuperar lo aprobado: ' + e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function adaptar() {
    setOcupado('adaptar'); setAviso(''); setPara('todas')
    try {
      // El editor escribe a partir del resumen de la pieza: ahí va el texto del medio.
      const antes = sinGuardar.get(pieza.id)
      sinGuardar.set(pieza.id, { mesa, redes: new Set([...(antes?.redes ?? []), ...filas.filter(v => !v.id).map(v => v.red)]), base: true })
      if (!await guardar()) throw new Error('No se pudo guardar tu texto. Probá de nuevo.')
      const { data, error } = await supabase.from('up_variantes').select('id, red, nombre, texto, contenido, alertas, estado').eq('pieza_madre_id', pieza.id).neq('estado', 'enviada')
      if (error) throw new Error(error.message)
      const fijas = data.filter(v => !v.nombre && !cambiaConElTexto(v)).map(({ id, texto, contenido, alertas, estado }) => ({ id, texto, contenido, alertas, estado }))
      if (fijas.length) localStorage.setItem(claveRespaldo(pieza.id), JSON.stringify(fijas))
      const e = await editor({ accion: 'armar', pieza_id: pieza.id })
      await reponer(pieza.id)
      if (!e) await marcarDelEditor(pieza.id)
      await recargar()
      setAviso(e ? `No se pudo adaptar: ${e}` : 'Listo: el editor adaptó tu texto a cada red.')
    } catch (e) {
      setAviso(e.message)
    }
    setOcupado('')
  }
  async function sumar() {
    setOcupado('sumar'); setAviso('')
    await guardar()
    const e = await editor({ accion: 'variante', pieza_id: pieza.id, nombre: otra.trim() })
    if (e) setAviso(e); else setOtra('')
    setOcupado(''); alCambiar()
  }
  async function mandar() {
    setOcupado('mandar'); setAviso('')
    try {
      if (!await guardar()) throw new Error('hay cambios sin guardar')
      const { data: vs, error: e0 } = await supabase.from('up_variantes').select(COLUMNAS_VARIANTE).eq('pieza_madre_id', pieza.id)
      if (e0) throw new Error(e0.message)
      const { dias } = planDeEnvio(vs, { pieza: mesa.titulo.trim() || pieza.titulo, material: material.titulo, fecha })
      for (const d of dias) {
        const { data: cal, error } = await supabase.from('up_calendario').insert(d.calendario).select('id').single()
        if (error) throw new Error(error.message)
        const nuevas = d.variantes.map(v => ({ calendario_id: cal.id, fecha, red: v.red === 'video' ? 'instagram' : v.red, texto: v.texto, contenido: contenidoParaCalendario(v), estado: 'aprobado' }))
        const { error: e2 } = await supabase.from('up_piezas').insert(nuevas)
        if (e2) throw new Error(e2.message)
        const { error: e3 } = await supabase.from('up_variantes').update({ estado: 'enviada', calendario_id: cal.id }).in('id', d.variantes.map(v => v.id))
        if (e3) throw new Error(e3.message)
      }
      await recargar()
      setAviso(`Listo: quedaron en el calendario para el ${fechaDia(fecha)}.`)
    } catch (e) {
      setAviso('No se pudo mandar: ' + e.message)
      await recargar().catch(() => {})
    }
    setOcupado('')
  }

  const texto = para === 'todas' ? mesa.base : mesa.redes[para].texto
  const trabajando = Boolean(ocupado) || pieza.estado === 'armando'
  const tarjeta = r => <TarjetaRed key={r} v={mesa.redes[r]} activa={para === r} hacer={hacer} abrirPublicacion={abrirPublicacion} />
  const otras = variantes.filter(v => v.red === 'otra')
  return (
    <>
      <fieldset className="up-ms" disabled={trabajando}>
        <div className="up-ms-lado">{tarjeta('x')}{tarjeta('video')}</div>
        <div className="up-ms-centro">
          <section className="up-ms-hoja">
            {propia ? (
              <>
                <select className="up-ms-pilar" aria-label="Pilar" value={mesa.pilar} onChange={e => seguir({ pilar: e.target.value })}>
                  {Object.entries(NOMBRE_PILAR).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select>
                <input className="up-ms-titulo" aria-label="Título de la pieza" placeholder="Título de la pieza" maxLength={120} value={mesa.titulo} onChange={e => seguir({ titulo: e.target.value })} />
              </>
            ) : (
              <>
                <div className="up-ms-meta">{[NOMBRE_PILAR[pieza.pilar], pieza.dato && `${pieza.dato}${pieza.dato_detalle ? `: ${pieza.dato_detalle}` : ''}`, pieza.fuente, pieza.chequeo ? 'dato chequeado' : 'sale del material'].filter(Boolean).join(' · ')}</div>
                <h2>{pieza.titulo}</h2>
              </>
            )}
            <div className="up-ms-para" role="group" aria-label="Para qué red escribís">
              {['todas', ...REDES_MESA].map(r => (
                <button key={r} aria-pressed={para === r} disabled={r !== 'todas' && mesa.redes[r].estado !== 'borrador'} onClick={() => elegirPara(r)}>{r === 'todas' ? 'Todas' : NOMBRE_MESA[r]}</button>
              ))}
            </div>
            <label className="up-ms-ayuda" htmlFor="ms-texto">{para === 'todas' ? 'Lo que escribís acá cambia todas las redes a la vez, menos las aprobadas y las que escribiste aparte.' : `Estás escribiendo solo para ${NOMBRE_MESA[para]}. Las otras no cambian.`}</label>
            <textarea id="ms-texto" ref={editor_} className="up-ms-texto" spellCheck="true" lang="es" placeholder="Escribí acá. Alrededor vas viendo cómo queda en cada red." value={texto} onChange={e => escribir(e.target.value)} />
            <div className="up-ms-pie">
              <span role="status">{texto.trim() ? texto.trim().split(/\s+/).length : 0} palabras · {texto.length} caracteres{estado && ` · ${estado}`}</span>
              <button className="up-btn" disabled={!mesa.base.trim()} onClick={adaptar}>{ocupado === 'adaptar' || pieza.estado === 'armando' ? 'Adaptando…' : 'Adaptar con el editor'}</button>
            </div>
            <button className="up-ms-aprobar" disabled={para === 'todas' ? !aprobables.length : !texto.trim()} onClick={aprobar}>
              {para !== 'todas' ? `Aprobar ${NOMBRE_MESA[para]}` : aprobables.length === 1 ? `Aprobar ${NOMBRE_MESA[aprobables[0].red]}` : aprobables.length ? `Aprobar las ${aprobables.length} redes` : filas.some(v => v.estado !== 'borrador') ? 'Todo aprobado' : 'Aprobar'}
            </button>
            {alCalendario > 0 && (
              <div className="up-ms-envio">
                <label htmlFor="ms-dia">Día</label>
                <input id="ms-dia" className="up-pz-input up-pz-fecha" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
                <button className="up-btn up-btn-p" disabled={!fecha} onClick={mandar}>{ocupado === 'mandar' ? 'Mandando…' : alCalendario === 1 ? 'Mandar la aprobada al calendario' : `Mandar las ${alCalendario} aprobadas al calendario`}</button>
              </div>
            )}
            {aviso && <p className="up-ms-aviso" role="status">{aviso}</p>}
            {pieza.estado === 'error' && !aviso && <p className="up-ms-aviso">La última vez el editor no pudo armar las redes: {pieza.error}</p>}
          </section>
          {tarjeta('web')}
        </div>
        <div className="up-ms-lado">{tarjeta('linkedin')}{tarjeta('instagram')}</div>
      </fieldset>
      <div className="up-pz-vars">
        {otras.map(v => <Variante key={v.id + v.updated_at} v={v} alCambiar={alCambiar} />)}
        <article className="up-pz-var up-pz-var-otra">
          <div className="up-pz-var-otra-1">¿Otra red?</div>
          <div className="up-pz-meta">Newsletter, Threads, un guion para YouTube largo…</div>
          <input className="up-pz-input" type="text" aria-label="Otra red" placeholder="Newsletter" value={otra} onChange={e => setOtra(e.target.value)} />
          <button className="up-btn" disabled={trabajando || !otra.trim()} onClick={sumar}>{ocupado === 'sumar' ? 'Escribiendo…' : 'Sumar variante'}</button>
        </article>
      </div>
    </>
  )
}

// Las piezas de la hoja, para pasar de una a otra.
function TiraPiezas({ piezas, activa, abrir, nueva }) {
  const tira = useRef(null)
  useEffect(() => { tira.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [activa])
  return (
    <nav className="up-ms-piezas" aria-label="Piezas de esta hoja" ref={tira}>
      <button onClick={() => abrir(null)}>Ver todas las piezas</button>
      {piezas.map(p => (
        <button key={p.id} className={p.id === activa ? 'on' : ''} aria-current={p.id === activa ? 'true' : undefined} onClick={() => abrir(p.id)}><small>{dos(p.orden)}</small>{p.titulo}</button>
      ))}
      <button className="up-ms-nueva" onClick={nueva}>+ Escribir desde cero</button>
    </nav>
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

export default function Piezas({ abrirPublicacion }) {
  const [vista, setVista] = useState({ material: null, pieza: null }) // material: el id de la hoja abierta, o 'nuevo'
  const [materiales, setMateriales] = useState(null)
  const [piezas, setPiezas] = useState([])
  const [variantes, setVariantes] = useState([])
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    const [m, p] = await Promise.all([
      supabase.from('up_materiales').select('*').order('created_at'),
      supabase.from('up_piezas_madre').select(`*, up_variantes(${COLUMNAS_VARIANTE})`).order('orden'),
    ])
    if (m.error || p.error) { setError((m.error || p.error).message); return }
    const todas = (p.data || []).map(x => ({ ...x, variantes: x.up_variantes.length }))
    setMateriales((m.data || []).map(x => ({ ...x, propuestas: todas.filter(y => y.material_id === x.id).length })))
    // Al entrar se abre la última hoja; si todavía no hay ninguna, el formulario.
    const ultima = m.data?.at(-1)?.id
    setVista(v => (v.material ? v : { material: ultima ?? 'nuevo', pieza: piezaInicial(todas.filter(x => x.material_id === ultima))?.id ?? null }))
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

  if (error && !materiales) return <div className="up-error">No se pudieron cargar las piezas: {error}</div>
  if (!materiales) return <div className="up-vacio">Cargando…</div>
  const material = materiales.find(m => m.id === vista.material)
  const pieza = piezas.find(p => p.id === vista.pieza)
  // Si mientras el editor trabajaba ella se fue a otra hoja, no se la saca de ahí.
  const abrirDesde = (hoja, destino) => setVista(v => (v.material === hoja ? destino : v))
  const deHoja = material ? piezas.filter(p => p.material_id === material.id) : []
  // Una hoja se abre en la mesa de su primera pieza armada; si el material todavía no tiene piezas, en su lista.
  const abrirHoja = id => setVista({ material: id, pieza: piezaInicial(piezas.filter(p => p.material_id === id))?.id ?? null })

  async function nueva() {
    const fila = { material_id: material.id, orden: Math.max(0, ...deHoja.map(p => p.orden)) + 1, titulo: 'Pieza nueva', pilar: 'proyectos', fuente: FUENTE_PROPIA, elegida: true, estado: 'lista' }
    const { data, error: e } = await supabase.from('up_piezas_madre').insert(fila).select('id').single()
    if (e) { setAviso('No se pudo crear la pieza: ' + e.message); return }
    setAviso('')
    await cargar()
    setVista({ material: material.id, pieza: data.id })
  }
  return (
    <>
      {!material && <MaterialNuevo abrir={id => abrirDesde('nuevo', { material: id, pieza: null })} alCambiar={cargar} />}
      {material && !pieza && <ListaPiezas key={material.id} material={material} piezas={deHoja} abrirPieza={id => abrirDesde(material.id, { material: material.id, pieza: id })} alCambiar={cargar} />}
      {material && pieza && <>
        <TiraPiezas piezas={deHoja} activa={pieza.id} abrir={id => setVista({ material: material.id, pieza: id })} nueva={nueva} />
        {aviso && <div className="up-error">{aviso}</div>}
        <Mesa key={pieza.id} material={material} pieza={pieza} variantes={variantes.filter(v => v.pieza_madre_id === pieza.id)} abrirPublicacion={abrirPublicacion} alCambiar={cargar} />
      </>}
      <Hojas materiales={materiales} activa={material ? material.id : 'nuevo'} abrir={abrirHoja} />
    </>
  )
}
