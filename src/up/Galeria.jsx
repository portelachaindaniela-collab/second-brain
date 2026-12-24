import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { SECCIONES, agruparGaleria, leerLink } from './galeria.mjs'

const CAMPOS = 'id,tipo,titulo,url,fuente,miniatura,anio,nota'

function Tarjeta({ item, borrar }) {
  return (
    <li className="up-gal-item">
      <a href={item.url} target="_blank" rel="noreferrer" className="up-gal-link">
        {item.miniatura ? <img src={item.miniatura} alt="" loading="lazy" /> : <span className="up-gal-sin">{item.fuente}</span>}
        <strong>{item.titulo}</strong>
      </a>
      <small>{[item.fuente, item.anio].filter(Boolean).join(' · ')}</small>
      {item.nota && <p>{item.nota}</p>}
      <button className="up-link" onClick={() => borrar(item)}>Sacar</button>
    </li>
  )
}

export default function Galeria() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [nuevo, setNuevo] = useState({ url: '', titulo: '', tipo: 'propio', anio: '' })
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    supabase.from('up_galeria').select(CAMPOS)
      .then(({ data, error }) => {
        if (error) { setError('No se pudo cargar la galería: ' + error.message); return }
        setItems(data || [])
      })
  }, [])

  async function agregar(e) {
    e.preventDefault()
    setAviso('')
    const link = leerLink(nuevo.url)
    if (!link) { setAviso('Ese link no se puede abrir: copialo entero, con https://.'); return }
    setOcupado(true)
    const anio = Number.parseInt(nuevo.anio, 10)
    const { data, error } = await supabase.from('up_galeria')
      .insert({ ...link, tipo: nuevo.tipo, titulo: nuevo.titulo.trim(), anio: Number.isFinite(anio) ? anio : null })
      .select(CAMPOS).single()
    setOcupado(false)
    if (error) { setAviso(error.code === '23505' ? 'Ese link ya está en la galería.' : 'No se pudo agregar: ' + error.message); return }
    setItems(is => [...is, data])
    setNuevo(n => ({ ...n, url: '', titulo: '', anio: '' }))
  }

  async function borrar(item) {
    if (!window.confirm(`¿Sacar «${item.titulo}» de la galería?`)) return
    const { error } = await supabase.from('up_galeria').delete().eq('id', item.id)
    if (error) { setAviso('No se pudo sacar: ' + error.message); return }
    setItems(is => is.filter(i => i !== item))
  }

  if (error) return <p role="alert" className="up-error">{error}</p>
  if (!items) return <p className="up-vacio">Cargando…</p>

  return (
    <>
      <div className="up-enc">
        <div className="up-antetitulo">Galería · {items.length} {items.length === 1 ? 'pieza' : 'piezas'}</div>
        <h2 className="up-titular-1">Lo tuyo en internet</h2>
        <p className="up-bajada">Tus videos, los programas donde participaste y tus perfiles, todo junto para mostrar tu trabajo.</p>
        {aviso && <p role="alert" className="up-aviso-nota up-aviso-error">{aviso}</p>}
      </div>
      <form className="up-gal-form" onSubmit={agregar}>
        <input className="up-campo" value={nuevo.url} onChange={e => setNuevo(n => ({ ...n, url: e.target.value }))} placeholder="Pegá el link" aria-label="Link" />
        <input className="up-campo" value={nuevo.titulo} onChange={e => setNuevo(n => ({ ...n, titulo: e.target.value }))} placeholder="Título" aria-label="Título" />
        <select className="up-campo" value={nuevo.tipo} onChange={e => setNuevo(n => ({ ...n, tipo: e.target.value }))} aria-label="Sección">
          {SECCIONES.map(s => <option key={s.id} value={s.id}>{s.titulo}</option>)}
        </select>
        <input className="up-campo" value={nuevo.anio} onChange={e => setNuevo(n => ({ ...n, anio: e.target.value }))} placeholder="Año" aria-label="Año" inputMode="numeric" />
        <button className="up-btn up-btn-p" disabled={ocupado || !nuevo.url.trim() || !nuevo.titulo.trim()}>Agregar</button>
      </form>
      {agruparGaleria(items).map(s => (
        <section key={s.id} className="up-bloque">
          <h3 className="up-titular-2">{s.titulo}</h3>
          {s.items.length === 0 ? <p className="up-vacio">Nada todavía.</p> : (
            <ul className="up-galeria">{s.items.map(i => <Tarjeta key={i.id} item={i} borrar={borrar} />)}</ul>
          )}
        </section>
      ))}
    </>
  )
}
