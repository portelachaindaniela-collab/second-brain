import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { hoyIso, fechaLarga } from './fechas.js'
import { copiar, copiarYa } from './copiar.js'
import { nombreRed, repartir, cuenta, tapaDe, sinDia, textoBajar, leerLink, posteosDe, abrirX, paraPegar } from './hoy.mjs'

// Hoy: qué sale y con qué. De cada red se copia el texto, se bajan las imágenes o el video y se marca lo publicado.
// UP no publica nada solo: abre la red con lo que se puede dejar listo y dice qué hacer ahí.
const BUCKET = 'up-adjuntos'
const LARGO = 420
const ABRIR = { linkedin: 'https://www.linkedin.com/feed/?shareActive=true', instagram: 'https://www.instagram.com/' }
const PASO = {
  linkedin: 'Se copia el texto y se abre LinkedIn: pegalo en «Crear publicación».',
  instagram: 'Bajá las imágenes, abrí Instagram, tocá «Crear», elegilas en orden y pegá el texto.',
  video: 'Bajá el video, subilo a la red y pegá el texto.',
  web: 'La nota la sube Claude al blog: pedísela en el proyecto. Cuando esté, guardá el link acá.',
}
const UNA_HORA = 3600
const fechaChica = iso => { const f = fechaLarga(iso); return f.charAt(0).toLowerCase() + f.slice(1) }

async function bajar(archivos, urls) {
  for (const a of archivos) {
    const r = await fetch(urls[a.ruta])
    if (!r.ok) throw new Error('no se pudo bajar ' + a.nombre)
    const url = URL.createObjectURL(await r.blob())
    Object.assign(document.createElement('a'), { href: url, download: a.nombre }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
}

function Copiar({ texto, children = 'Copiar texto' }) {
  const [dice, setDice] = useState('')
  return <button type="button" onClick={() => copiar(texto).then(() => setDice('Copiado'), () => setDice('No se pudo copiar'))}>{dice || children}</button>
}

function Tarjeta({ s, urls, alCambiar }) {
  const [abierto, setAbierto] = useState(false)
  const [pide, setPide] = useState(false)
  const [link, setLink] = useState('')
  const [bajando, setBajando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [copiado, setCopiado] = useState(false)
  const lista = Boolean(s.publicada_at)
  const posteos = s.red === 'x' ? posteosDe(s.texto) : []
  const pegar = paraPegar(s)
  const texto = s.archivos.length ? pegar : s.texto
  const largo = texto.length > LARGO
  const faltaArchivo = !s.archivos.length && { instagram: 'Todavía faltan las imágenes: pedíselas a Claude en el proyecto.', video: 'Todavía falta el video: pedíselo a Claude en el proyecto.' }[s.red]
  const paso = faltaArchivo || (posteos.length > 1 ? 'X se abre con el posteo 1 ya escrito. Para cada uno de los que siguen: copialo acá, tocá el + en X y pegalo. Después publicá todo junto.' : PASO[s.red])
  const red = nombreRed(s)

  async function guardar(cambios) {
    const { error } = await supabase.from('up_salidas').update(cambios).eq('id', s.id)
    if (error) { setAviso('No se pudo guardar: ' + error.message); return }
    setPide(false); setLink(''); setAviso('')
    await alCambiar()
  }
  function publicada(e) {
    e.preventDefault()
    const { link: url, error } = leerLink(link)
    if (error) setAviso(error)
    else guardar({ publicada_at: new Date().toISOString(), url_publicada: url })
  }
  // Primero copia y después se abre la red. Si no se pudo copiar, no la abre: lo dice acá.
  function copiarYAbrir(e) {
    const ok = copiarYa(pegar)
    if (!ok) e.preventDefault()
    setCopiado(ok)
    setAviso(ok ? '' : 'No se pudo copiar el texto. Seleccionalo, copialo a mano y abrí la red vos.')
  }
  async function alBajar() {
    setBajando(true); setAviso('')
    try { await bajar(s.archivos, urls) } catch (e) { setAviso('No se pudo bajar todo: ' + e.message) }
    setBajando(false)
  }
  return (
    <article className={'up-hoy-red' + (s.archivos.length || s.red === 'web' ? ' ancha' : '') + (lista ? ' lista' : '')} data-red={s.red}>
      <div className="up-hoy-enc"><h3>{red}</h3><span>{lista ? 'Publicada' : 'Falta publicar'}</span></div>
      {s.archivos.length > 0 && (
        <div className="up-hoy-placas" tabIndex={0} role="group" aria-label={`Imágenes de ${red}`}>
          {s.archivos.map((a, i) => (a.tipo?.startsWith('video/')
            ? <video key={a.ruta} src={urls[a.ruta]} controls preload="metadata" />
            : <img key={a.ruta} src={urls[a.ruta]} alt={`Placa ${i + 1}`} />))}
        </div>
      )}
      {texto && <div className={'up-hoy-txt' + (largo && !abierto ? ' corta' : '')}>{texto}</div>}
      {largo && <button className="up-hoy-mas" onClick={() => setAbierto(!abierto)}>{abierto ? 'Ver menos' : 'Ver todo'}</button>}
      {!lista && paso && <p className="up-hoy-paso">{paso}</p>}
      <form className="up-hoy-acc" onSubmit={publicada}>
        {s.archivos.length > 0 && <button type="button" disabled={bajando} onClick={alBajar}>{bajando ? 'Bajando…' : textoBajar(s.archivos)}</button>}
        {!lista && posteos.length > 0 && <a className="boton lleno" href={abrirX(posteos[0])} target="_blank" rel="noreferrer">{posteos.length > 1 ? 'Abrir X con el posteo 1' : 'Abrir X con el texto'}</a>}
        {posteos.length > 1 && posteos.slice(lista ? 0 : 1).map((p, i) => <Copiar key={i} texto={p}>{`Copiar posteo ${i + (lista ? 1 : 2)}`}</Copiar>)}
        {!lista && ABRIR[s.red] && s.texto && !faltaArchivo && <a className="boton lleno" href={ABRIR[s.red]} target="_blank" rel="noreferrer"
          onClick={copiarYAbrir}>Copiar y abrir {red}</a>}
        {s.texto && posteos.length < 2 && (lista || !ABRIR[s.red] || faltaArchivo) && <Copiar texto={posteos[0] ?? pegar} />}
        {!lista && !pide && <button type="button" onClick={() => setPide(true)}>Ya lo publiqué</button>}
        {!lista && pide && <>
          <input autoFocus type="text" inputMode="url" placeholder="Pegá el link, si querés" aria-label={`Link de la publicación en ${red}`} value={link} onChange={e => setLink(e.target.value)} />
          <button type="submit" className="lleno">Listo</button>
        </>}
        {lista && s.url_publicada && <a href={s.url_publicada} target="_blank" rel="noreferrer">{s.red === 'web' ? 'Abrir la nota' : 'Ver la publicación'}</a>}
        {lista && <button type="button" onClick={() => guardar({ publicada_at: null, url_publicada: null })}>Me equivoqué</button>}
      </form>
      {copiado && !lista && <p className="up-hoy-copiado" role="status">Texto copiado. Pegalo en {red} con Ctrl + V.</p>}
      {aviso && <p className="up-hoy-aviso" role="status">{aviso}</p>}
    </article>
  )
}

function Pieza({ g, antes, urls, alCambiar }) {
  const [mueve, setMueve] = useState(false)
  const [aviso, setAviso] = useState('')
  const faltan = g.salidas.filter(s => !s.publicada_at)
  async function mover(fecha) {
    if (!fecha) return
    const { error } = await supabase.from('up_salidas').update({ fecha }).in('id', faltan.map(s => s.id))
    if (error) setAviso('No se pudo cambiar el día: ' + error.message)
    else await alCambiar()
  }
  return (
    <section className="up-hoy-pieza">
      <p className="up-hoy-gris">{antes}</p>
      <h2>{g.titulo}</h2>
      <p className="up-hoy-gris"><span role="status">{cuenta(g.salidas)}</span>
        {faltan.length > 0 && (mueve
          ? <input type="date" aria-label="Día nuevo" min={hoyIso()} onChange={e => mover(e.target.value)} />
          : <button className="up-hoy-mas" onClick={() => setMueve(true)}>Cambiar el día</button>)}
      </p>
      {aviso && <p className="up-hoy-aviso" role="status">{aviso}</p>}
      <div className="up-hoy-redes">{g.salidas.map(s => <Tarjeta key={s.id} s={s} urls={urls} alCambiar={alCambiar} />)}</div>
    </section>
  )
}

export default function Hoy({ abrirPieza }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [elegida, setElegida] = useState(null)

  const cargar = useCallback(async () => {
    const hoy = hoyIso()
    const [s, p] = await Promise.all([
      supabase.from('up_salidas').select('*').or(`fecha.gte.${hoy},publicada_at.is.null`).order('created_at'),
      supabase.from('up_piezas_madre').select('id, material_id, titulo, portada, elegida, up_variantes(red, nombre, texto, estado)').eq('elegida', true).order('created_at').order('orden'),
    ])
    if (s.error || p.error) { setError((s.error || p.error).message); return }
    // Los archivos son privados: cada uno se ve con un link que dura una hora.
    const rutas = [...new Set([...s.data.flatMap(x => [x.portada, ...x.archivos.map(a => a.ruta)]), ...p.data.map(x => x.portada)].filter(Boolean))]
    const firmas = rutas.length ? await supabase.storage.from(BUCKET).createSignedUrls(rutas, UNA_HORA) : { data: [] }
    if (firmas.error) { setError(firmas.error.message); return }
    setDatos({ ...repartir(s.data, hoy), piezas: sinDia(p.data), urls: Object.fromEntries(firmas.data.filter(f => f.signedUrl).map(f => [f.path, f.signedUrl])) })
    setError('')
  }, [])

  // Al volver a la pantalla se lee de nuevo: ahí aparece lo que se cargó mientras tanto, y los links siguen vigentes.
  useEffect(() => {
    cargar()
    const volver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [cargar])

  if (!datos) return error ? <div className="up-error">No se pudo cargar lo de hoy: {error}</div> : <div className="up-vacio">Cargando…</div>
  const { hoy, atrasadas, futuras, piezas, urls } = datos
  const vienen = [
    ...futuras.map(g => ({ clave: g.clave, titulo: g.titulo, tapa: tapaDe(g), nota: `Sale el ${fechaChica(g.fecha)}`, g })),
    ...piezas.map(p => ({ clave: p.id, titulo: p.titulo, tapa: p.portada, nota: p.estado, p })),
  ]
  const abierta = vienen.find(v => v.clave === elegida)
  return (
    <div className="up-hoy">
      {error && <div className="up-error">No se pudo actualizar: {error}</div>}
      {hoy.map(g => <Pieza key={g.clave} g={g} antes={`${fechaLarga()}. Sale hoy:`} urls={urls} alCambiar={cargar} />)}
      {!hoy.length && <section className="up-hoy-pieza"><p className="up-hoy-gris">{fechaLarga()}.</p><h2>Hoy no sale nada</h2></section>}
      {atrasadas.map(g => <Pieza key={g.clave} g={g} antes={`Quedó sin publicar del ${fechaChica(g.fecha)}:`} urls={urls} alCambiar={cargar} />)}
      <section>
        <h2 className="up-hoy-sub">Qué viene</h2>
        <p className="up-hoy-gris">{vienen.length ? 'Cuando apruebes una, decile a Claude qué día sale o mandala vos desde Piezas.' : 'Todavía no hay nada preparado.'}</p>
        <div className="up-hoy-viene">
          {vienen.map(v => (
            <button key={v.clave} aria-expanded={v.clave === elegida} onClick={() => setElegida(v.clave === elegida ? null : v.clave)}>
              {v.tapa && urls[v.tapa] ? <img src={urls[v.tapa]} alt="" /> : <i aria-hidden="true">{v.titulo.charAt(0)}</i>}
              {v.titulo}<small>{v.nota}</small>
            </button>
          ))}
        </div>
        {abierta?.g && <Pieza key={abierta.clave} g={abierta.g} antes={`${abierta.nota}:`} urls={urls} alCambiar={cargar} />}
        {abierta?.p && (
          <article className="up-hoy-red up-hoy-borrador">
            <div className="up-hoy-enc"><h3>{abierta.titulo}</h3><span>{abierta.p.muestra.estado === 'borrador' ? 'Borrador' : 'Texto'} de {nombreRed(abierta.p.muestra)}</span></div>
            <div className="up-hoy-txt">{abierta.p.muestra.texto}</div>
            <div className="up-hoy-acc"><button onClick={() => abrirPieza({ material: abierta.p.material_id, pieza: abierta.p.id })}>Abrir en Piezas</button></div>
          </article>
        )}
      </section>
    </div>
  )
}
