import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { NOMBRE_RED } from './pipeline.js'
import { fechaLarga } from './fechas.js'
import { paraCalendario, manana, separar } from './campanas.mjs'

const CAMPOS = 'id,marca,campana,que_hicieron,por_que,idea,fuente_url,fuente_titulo,estado,calendario_id,created_at'
const REDES = ['linkedin', 'x', 'instagram', 'youtube']

function Campana({ c, llevar, descartar }) {
  const [abierta, setAbierta] = useState(false)
  const [fecha, setFecha] = useState(manana())
  const [redes, setRedes] = useState(['linkedin', 'x'])
  const [ocupado, setOcupado] = useState(false)
  const alternar = r => setRedes(rs => (rs.includes(r) ? rs.filter(x => x !== r) : [...rs, r]))

  async function confirmar() {
    setOcupado(true)
    const ok = await llevar(c, fecha, REDES.filter(r => redes.includes(r)))
    setOcupado(false)
    if (ok) setAbierta(false)
  }

  return (
    <li className="up-camp">
      <div className="up-antetitulo">{c.marca}</div>
      <h3 className="up-titular-2">{c.campana}</h3>
      <p>{c.que_hicieron}</p>
      {c.por_que && <p className="up-camp-porque"><b>Por qué está buena:</b> {c.por_que}</p>}
      <p className="up-camp-idea"><b>Idea de post:</b> {c.idea}</p>
      <a href={c.fuente_url} target="_blank" rel="noreferrer" className="up-link">{c.fuente_titulo || 'Ver la fuente'}</a>
      {c.estado === 'usada' ? <small>Ya está en el calendario.</small> : abierta ? (
        <div className="up-camp-llevar">
          <label className="up-campo-l">Día
            <input type="date" className="up-campo" value={fecha} onChange={e => setFecha(e.target.value)} />
          </label>
          <fieldset className="up-campo-l up-redes-check">
            <legend>Redes</legend>
            {REDES.map(r => <label key={r}><input type="checkbox" checked={redes.includes(r)} onChange={() => alternar(r)} />{NOMBRE_RED[r]}</label>)}
          </fieldset>
          <div className="up-acciones">
            <button className="up-btn" disabled={ocupado} onClick={() => setAbierta(false)}>Cancelar</button>
            <button className="up-btn up-btn-p" disabled={ocupado || !fecha || !redes.length} onClick={confirmar}>Llevar al {fecha ? fechaLarga(fecha).toLowerCase() : 'calendario'}</button>
          </div>
        </div>
      ) : (
        <div className="up-acciones">
          <button className="up-btn" onClick={() => descartar(c)}>No me interesa</button>
          <button className="up-btn up-btn-p" onClick={() => setAbierta(true)}>Llevar al calendario</button>
        </div>
      )}
    </li>
  )
}

export default function Campanas() {
  const [campanas, setCampanas] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [buscando, setBuscando] = useState(false)

  const cargar = () => supabase.from('up_campanas').select(CAMPOS).neq('estado', 'descartada').order('created_at', { ascending: false }).limit(60)
    .then(({ data, error }) => {
      if (error) { setError('No se pudieron cargar las campañas: ' + error.message); return }
      setCampanas(data || [])
    })
  useEffect(() => { cargar() }, [])

  async function buscar() {
    setBuscando(true); setAviso('')
    const { data, error } = await supabase.functions.invoke('up-campanas', { body: {} })
    let r = data
    if (error?.context) { try { r = await error.context.json() } catch { /* queda el error genérico */ } }
    setBuscando(false)
    setAviso(error || r?.error ? (r?.error || 'El investigador no respondió. Probá de nuevo.') : r?.mensaje || '')
    cargar()
  }

  async function llevar(c, fecha, redes) {
    setAviso('')
    const { dato, dia } = paraCalendario(c, fecha, redes)
    const { data: ult } = await supabase.from('up_ficha_datos').select('orden').eq('grupo', 'Campañas').order('orden', { ascending: false }).limit(1).maybeSingle()
    const { error: eF } = await supabase.from('up_ficha_datos').insert({ ...dato, orden: (ult?.orden ?? 0) + 1 })
    if (eF) { setAviso('No se pudo pasar a la Ficha: ' + eF.message); return false }
    const { data: d, error: eC } = await supabase.from('up_calendario').insert(dia).select('id').single()
    if (eC) { setAviso('Quedó en la Ficha pero no en el calendario: ' + eC.message); return false }
    await supabase.from('up_campanas').update({ estado: 'usada', calendario_id: d.id }).eq('id', c.id)
    setCampanas(cs => cs.map(x => (x.id === c.id ? { ...x, estado: 'usada', calendario_id: d.id } : x)))
    setAviso(`Listo: «${c.idea}» quedó en el calendario y lo que hicieron, en la Ficha.`)
    return true
  }

  async function descartar(c) {
    const { error } = await supabase.from('up_campanas').update({ estado: 'descartada' }).eq('id', c.id)
    if (error) { setAviso('No se pudo sacar: ' + error.message); return }
    setCampanas(cs => cs.filter(x => x.id !== c.id))
  }

  if (error) return <p role="alert" className="up-error">{error}</p>
  if (!campanas) return <p className="up-vacio">Cargando…</p>
  const { nuevas, usadas } = separar(campanas)

  return (
    <>
      <div className="up-enc">
        <div className="up-antetitulo up-antetitulo-acciones">Investigador de campañas · los lunes a la mañana
          <button className="up-btn" disabled={buscando} onClick={buscar}>{buscando ? 'Buscando… (tarda un minuto)' : 'Buscar ahora'}</button>
        </div>
        <h2 className="up-titular-1">Campañas para analizar</h2>
        <p className="up-bajada">Publicidades y campañas que se destacan por la idea, el uso de IA o cómo comunican. Las que llevás al calendario pasan a la Ficha con su fuente, así los agentes escriben tu análisis sin inventar nada.</p>
        {aviso && <p role="status" className="up-aviso-nota">{aviso}</p>}
      </div>
      <section className="up-bloque">
        <h3 className="up-titular-2">Nuevas</h3>
        {nuevas.length === 0 ? <p className="up-vacio">No hay campañas nuevas. El investigador busca los lunes; si querés, tocá «Buscar ahora».</p> : (
          <ul className="up-camps">{nuevas.map(c => <Campana key={c.id} c={c} llevar={llevar} descartar={descartar} />)}</ul>
        )}
      </section>
      {usadas.length > 0 && (
        <section className="up-bloque">
          <h3 className="up-titular-2">Ya en el calendario</h3>
          <ul className="up-camps">{usadas.map(c => <Campana key={c.id} c={c} llevar={llevar} descartar={descartar} />)}</ul>
        </section>
      )}
    </>
  )
}
