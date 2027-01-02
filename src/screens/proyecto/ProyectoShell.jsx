import { useState } from 'react'
import { CabeceraPantalla, Bloques, Bloque, Pie } from '../../estructura.jsx'
import Resumen from './Resumen.jsx'
import Docs from './Docs.jsx'
import Archivos from './Archivos.jsx'
import Calendario from './Calendario.jsx'
import Bandeja from '../Bandeja.jsx'

const HOJAS = [
  { key: 'resumen', label: 'Resumen' },
  { key: 'archivosydocs', label: 'Archivos y docs' },
  { key: 'mailcal', label: 'Mail y calendario' },
]

function textoFiltros({ busqueda, sinLeer }) {
  const partes = [sinLeer ? 'solo sin leer' : 'todos los mails del proyecto']
  if (busqueda.trim()) partes.push(`asunto con "${busqueda.trim()}"`)
  return partes.join(' · ')
}

// La cabecera, con las tres hojas del proyecto, es común a todas.
export default function ProyectoShell({ proyecto, abrirMail, hoja, setHoja }) {
  const [filtros, setFiltros] = useState({ busqueda: '', sinLeer: false })

  return (
    <div>
      <CabeceraPantalla titulo={proyecto.name} subtitulo={proyecto.summary || 'Sin descripción'} accion={<nav className="proyecto-hojas" aria-label="Partes del proyecto">
        {HOJAS.map(h => <button key={h.key} className={hoja === h.key ? 'active' : ''} aria-current={hoja === h.key ? 'page' : undefined} onClick={() => setHoja(h.key)}>{h.label}</button>)}
      </nav>} />
        <div className="proyecto-main">
          {hoja === 'resumen' && <Resumen proyecto={proyecto} irA={setHoja} />}
          {hoja === 'archivosydocs' && (
            <Bloques>
              <Archivos proyecto={proyecto} />
              <Docs proyecto={proyecto} />
            </Bloques>
          )}
          {hoja === 'mailcal' && <>
            <Bloques>
              <Calendario proyecto={proyecto} />
              <Bloque titulo="Mail">
                <Bandeja enBloque filtros={filtros} proyectoId={proyecto.id} abrirMail={abrirMail} />
              </Bloque>
            </Bloques>
            <Pie titulo="Filtros de mail" resumen={textoFiltros(filtros)} boton="Filtrar">
              <div className="action-row" style={{ marginBottom: 0 }}>
                <input aria-label="Buscar por asunto" placeholder="Buscar por asunto" value={filtros.busqueda} onChange={e => setFiltros(f => ({ ...f, busqueda: e.target.value }))} />
                <label className="check-label"><input type="checkbox" checked={filtros.sinLeer} onChange={e => setFiltros(f => ({ ...f, sinLeer: e.target.checked }))} />Solo sin leer</label>
              </div>
            </Pie>
          </>}
        </div>
    </div>
  )
}
