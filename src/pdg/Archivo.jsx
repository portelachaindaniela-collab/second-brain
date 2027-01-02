import { useState } from 'react'
import { Trabajo } from './Trabajos.jsx'

// Lo que escribieron los agentes de PDG mientras estuvieron (se sacaron el 2/1/2027).
export default function Archivo({ agentes, trabajos, cuentas, recargar }) {
  const [filtro, setFiltro] = useState('')
  const nombres = Object.fromEntries(agentes.map(a => [a.clave, a.nombre]))
  const nombreCuenta = Object.fromEntries(cuentas.map(c => [c.id, c.nombre]))
  const filtros = [...new Set(trabajos.map(t => t.agente))].map(a => [a, nombres[a] || a]).sort((a, b) => a[1].localeCompare(b[1]))
  const visibles = trabajos.filter(t => !filtro || t.agente === filtro)

  return (
    <section className="pdg-seccion">
      <div className="pdg-barra">
        <h3 className="pdg-h3">Archivo</h3>
        <span className="pdg-sp" />
        <div className="pdg-chips">
          {[['', 'Todo'], ...filtros].map(([v, l]) => <button key={v} className={filtro === v ? 'on' : ''} onClick={() => setFiltro(v)}>{l}</button>)}
        </div>
      </div>
      {visibles.length === 0 ? <p className="pdg-vacio">Nada por acá.</p>
        : visibles.map(t => <Trabajo key={t.id} trabajo={t} nombreAgente={nombres[t.agente]} cuenta={nombreCuenta[t.cuenta_id]} alCambiar={recargar} />)}
    </section>
  )
}
