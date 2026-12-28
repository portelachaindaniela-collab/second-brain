import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import EstaSemana from './EstaSemana.jsx'
import Calendario from './Calendario.jsx'
import Ficha from './Ficha.jsx'
import Agentes from './Agentes.jsx'
import Redes from './Redes.jsx'
import PantallaPublicacion from './PantallaPublicacion.jsx'
import Piezas from './Piezas.jsx'
import BS67 from '../bs67/BS67.jsx'

const PANTALLAS = [
  { id: 'semana', label: 'Esta semana', cuenta: 'necesita' },
  { id: 'publicacion', label: 'Publicación' },
  { id: 'piezas', label: 'Piezas' },
  { id: 'calendario', label: 'Calendario' },
  { id: 'ficha', label: 'Ficha de datos' },
  { id: 'redes', label: 'Redes' },
  { id: 'agentes', label: 'Agentes' },
]

function fechaConAnio() {
  const t = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export default function UpApp({ email, volver }) {
  const [pantalla, setPantalla] = useState(() => (new URLSearchParams(window.location.search).has('up_redes') ? 'redes' : 'semana'))
  const [cuentas, setCuentas] = useState({})
  const [version, setVersion] = useState(0) // sube cuando BS67 cambia algo, para recargar la pantalla
  const [foco, setFoco] = useState(null) // { fecha, red, calendarioId } que abre esa publicación

  // Lo que te necesita, para el menú: los días que esperan una respuesta y las piezas que quedaron en revisión.
  const contar = useCallback(async () => {
    const { data } = await supabase.from('up_piezas').select('calendario_id,estado').in('estado', ['falta_info', 'revision'])
    setCuentas({
      necesita: new Set((data || []).filter(p => p.estado === 'falta_info').map(p => p.calendario_id)).size + (data || []).filter(p => p.estado === 'revision').length,
    })
  }, [])

  useEffect(() => { contar() }, [contar])

  return (
    <div className="up">
      <div className="up-pag">
        <div className="up-tope">
          <button onClick={volver}>‹ Inicio</button>
          <span className="up-sp" />
          <span className="up-tope-email">{email}</span>
          <button onClick={() => supabase.auth.signOut()}>Salir</button>
        </div>
        <header className="up-cab">
          <div className="up-cab-izq">{fechaConAnio()}</div>
          <h1>UP</h1>
          <div className="up-cab-lema">Publicaciones de LinkedIn, X e Instagram</div>
        </header>
        <nav className="up-secc">
          {PANTALLAS.map(p => (
            <button key={p.id} className={pantalla === p.id ? 'on' : ''} onClick={() => { setFoco(null); setPantalla(p.id) }}>
              {p.label}{p.cuenta && cuentas[p.cuenta] > 0 && <span className="up-cuenta">{cuentas[p.cuenta]}</span>}
            </button>
          ))}
        </nav>
        <main className="up-cuerpo" key={version}>
          {pantalla === 'semana' && <EstaSemana abrirPublicacion={(fecha, red, calendarioId) => { setFoco({ fecha, red, calendarioId }); setPantalla('publicacion') }} abrirCalendario={() => setPantalla('calendario')} alCambiar={contar} />}
          {pantalla === 'calendario' && <Calendario abrirEdicion={(fecha, red, calendarioId) => { setFoco({ fecha, red, calendarioId }); setPantalla('publicacion') }} />}
          {pantalla === 'ficha' && <Ficha />}
          {pantalla === 'publicacion' && <PantallaPublicacion foco={foco} abrirFicha={() => { setFoco(null); setPantalla('ficha') }} />}
          {pantalla === 'piezas' && <Piezas abrirPublicacion={(fecha, red, calendarioId) => { setFoco({ fecha, red, calendarioId }); setPantalla('publicacion') }} />}
          {pantalla === 'redes' && <Redes />}
          {pantalla === 'agentes' && <Agentes />}
        </main>
      </div>
      <BS67 app="up" alCambiar={() => { setVersion(v => v + 1); contar() }} />
    </div>
  )
}
