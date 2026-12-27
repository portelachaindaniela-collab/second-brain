import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'

const CAMPOS = [
  { clave: 'como_hablo', titulo: 'Cómo hablás', filas: 6,
    ayuda: 'Tu tono, cómo arrancás un post, si usás humor, preguntas o listas, el largo que te gusta y las palabras que usás seguido.' },
  { clave: 'no_digo', titulo: 'Qué no decís nunca', filas: 4,
    ayuda: 'Palabras, frases hechas o temas que no van con vos. Por ejemplo: «sinergia», «disruptivo», hablar mal de un ex trabajo.' },
  { clave: 'ejemplos', titulo: 'Posts tuyos que te gusten', filas: 14,
    ayuda: 'Pegá de 5 a 10, separados por una línea en blanco. El Redactor imita el estilo; los hechos los sigue sacando solo de la Ficha.' },
]
const VACIA = { como_hablo: '', no_digo: '', ejemplos: '' }

export default function Voz() {
  const [guardada, setGuardada] = useState(null)
  const [voz, setVoz] = useState(VACIA)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    supabase.from('up_voz').select('como_hablo,no_digo,ejemplos').maybeSingle()
      .then(({ data, error }) => {
        if (error) { setError('No se pudo cargar tu guía de voz: ' + error.message); return }
        setGuardada(data || VACIA)
        setVoz(data || VACIA)
      })
  }, [])

  async function guardar() {
    setOcupado(true); setAviso('')
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('up_voz').upsert({ owner_id: user.id, ...voz, updated_at: new Date().toISOString() })
    setOcupado(false)
    if (error) { setAviso('No se pudo guardar: ' + error.message); return }
    setGuardada(voz)
    setAviso('Guardado. El Redactor la usa desde el próximo borrador.')
  }

  if (error) return <p role="alert" className="up-error">{error}</p>
  if (!guardada) return <p className="up-vacio">Cargando…</p>
  const cambio = CAMPOS.some(c => voz[c.clave] !== guardada[c.clave])

  return (
    <>
      <div className="up-enc">
        <div className="up-antetitulo">Tu voz</div>
        <h2 className="up-titular-1">Cómo escribís vos</h2>
        <p className="up-bajada">El Redactor lee esto antes de escribir cada pieza, para que suene a vos. No hace falta completar todo de una.</p>
        {aviso && <p role="status" className={`up-aviso-nota ${aviso.startsWith("Guardado") ? "up-aviso-ok" : "up-aviso-error"}`}>{aviso}</p>}
      </div>
      <div className="up-ficha">
        {CAMPOS.map(c => (
          <section key={c.clave} className="up-bloque">
            <h3 className="up-titular-2">{c.titulo}</h3>
            <p className="up-vacio">{c.ayuda}</p>
            <textarea className="up-editor" rows={c.filas} value={voz[c.clave]} aria-label={c.titulo}
              onChange={e => setVoz(v => ({ ...v, [c.clave]: e.target.value }))} />
          </section>
        ))}
      </div>
      <div className="up-acciones">
        <button className="up-btn up-btn-p" disabled={ocupado || !cambio} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </>
  )
}
