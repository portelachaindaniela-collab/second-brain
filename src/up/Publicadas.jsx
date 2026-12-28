import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { linksDe } from './archivos.js'
import { nombreRed, tapaDe, leerLink, publicadas } from './hoy.mjs'

// Publicadas: lo que ya salió. Se llena sola con «Ya lo publiqué» de Hoy; el link se puede sumar después.
const dia = iso => {
  const f = new Date(iso)
  return f.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', ...(f.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })
}

function Fila({ s, alCambiar }) {
  const [pide, setPide] = useState(false)
  const [link, setLink] = useState('')
  const [aviso, setAviso] = useState('')
  const red = nombreRed(s)
  async function guardar(e) {
    e.preventDefault()
    const { link: url, error } = leerLink(link)
    if (error || !url) { setAviso(error || 'Pegá el link de la publicación.'); return }
    const { error: e1 } = await supabase.from('up_salidas').update({ url_publicada: url }).eq('id', s.id)
    if (e1) { setAviso('No se pudo guardar: ' + e1.message); return }
    await alCambiar()
  }
  return (
    <li>
      <b>{red}</b><span>{dia(s.publicada_at)}</span>
      {s.url_publicada && <a href={s.url_publicada} target="_blank" rel="noreferrer">{s.red === 'web' ? 'Abrir la nota' : 'Ver la publicación'}</a>}
      {!s.url_publicada && !pide && <button className="up-hoy-mas" onClick={() => setPide(true)}>Sumar el link</button>}
      {!s.url_publicada && pide && (
        <form className="up-hoy-acc" onSubmit={guardar}>
          <input autoFocus type="text" inputMode="url" placeholder="Pegá el link" aria-label={`Link de la publicación en ${red}`} value={link} onChange={e => setLink(e.target.value)} />
          <button type="submit" className="lleno">Guardar</button>
        </form>
      )}
      {aviso && <p className="up-hoy-aviso" role="status">{aviso}</p>}
    </li>
  )
}

export default function Publicadas() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const { data, error: e1 } = await supabase.from('up_salidas').select('*').not('publicada_at', 'is', null)
    if (e1) { setError(e1.message); return }
    const grupos = publicadas(data)
    const { urls, error: e2 } = await linksDe(grupos.map(tapaDe))
    if (e2) { setError(e2.message); return }
    setDatos({ grupos, urls }); setError('')
  }, [])
  useEffect(() => { cargar() }, [cargar])

  if (!datos) return error ? <div className="up-error">No se pudieron cargar las publicadas: {error}</div> : <div className="up-vacio">Cargando…</div>
  const { grupos, urls } = datos
  return (
    <div className="up-hoy">
      {error && <div className="up-error">No se pudo actualizar: {error}</div>}
      <h2>Publicadas</h2>
      <p className="up-hoy-gris">{grupos.length ? 'Lo último que salió, primero.' : 'Todavía no hay nada. Cuando toques «Ya lo publiqué» en Hoy, aparece acá.'}</p>
      {grupos.map(g => {
        const tapa = urls[tapaDe(g)]
        return (
          <section key={g.clave} className="up-pub">
            {tapa ? <img src={tapa} alt="" /> : <i aria-hidden="true">{g.titulo.charAt(0)}</i>}
            <div><h3>{g.titulo}</h3><ul>{g.salidas.map(s => <Fila key={s.id} s={s} alCambiar={cargar} />)}</ul></div>
          </section>
        )
      })}
    </div>
  )
}
