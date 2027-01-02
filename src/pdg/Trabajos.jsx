import { useState } from 'react'
import { supabase } from '../supabase.js'
import Md from './Md.jsx'

const ESTADO = { borrador: 'Borrador', aprobado: 'Aprobado', descartado: 'Descartado' }
const fechaCorta = iso => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function Trabajo({ trabajo, nombreAgente, cuenta, alCambiar, abierto: abiertoInicial = false }) {
  const [abierto, setAbierto] = useState(abiertoInicial)
  const [copiado, setCopiado] = useState(false)
  const [aviso, setAviso] = useState('')

  async function estado(e) {
    const { error } = await supabase.from('pdg_trabajos').update({ estado: e }).eq('id', trabajo.id)
    if (error) { setAviso('No se pudo guardar: ' + error.message); return }
    alCambiar?.()
  }
  async function borrar() {
    if (!window.confirm('¿Borrar este trabajo?')) return
    const { error } = await supabase.from('pdg_trabajos').delete().eq('id', trabajo.id)
    if (error) { setAviso('No se pudo borrar: ' + error.message); return }
    alCambiar?.()
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(trabajo.texto); setCopiado(true); setTimeout(() => setCopiado(false), 1500) } catch { setAviso('No se pudo copiar.') }
  }

  return (
    <article className={`pdg-trabajo e-${trabajo.estado}${abierto ? ' abierto' : ''}`}>
      <button className="pdg-trabajo-cab" onClick={() => setAbierto(a => !a)} aria-expanded={abierto}>
        <span className="pdg-trabajo-agente">{nombreAgente || trabajo.agente}</span>
        {cuenta && <span className="pdg-trabajo-cuenta">{cuenta}</span>}
        {trabajo.pedido && <span className="pdg-trabajo-pedido">“{trabajo.pedido}”</span>}
        <span className="pdg-sp" />
        <span className={`pdg-estado e-${trabajo.estado}`}>{ESTADO[trabajo.estado]}</span>
        <span className="pdg-trabajo-fecha">{fechaCorta(trabajo.created_at)}</span>
      </button>
      {abierto && (
        <div className="pdg-trabajo-cuerpo">
          <Md texto={trabajo.texto} />
          {aviso && <p role="alert" className="pdg-error">{aviso}</p>}
          <div className="pdg-acciones">
            <button className="pdg-btn pdg-btn-borrar" onClick={borrar}>Borrar</button>
            <span className="pdg-sp" />
            <button className="pdg-btn" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar'}</button>
            {trabajo.estado !== 'descartado' && <button className="pdg-btn" onClick={() => estado('descartado')}>Descartar</button>}
            {trabajo.estado !== 'aprobado'
              ? <button className="pdg-btn pdg-btn-p" onClick={() => estado('aprobado')}>Aprobar</button>
              : <button className="pdg-btn" onClick={() => estado('borrador')}>Volver a borrador</button>}
          </div>
        </div>
      )}
    </article>
  )
}
