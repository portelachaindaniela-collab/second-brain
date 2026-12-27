import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { hoyIso } from './fechas.js'
import Hoy from './Hoy.jsx'
import Preguntas from './Preguntas.jsx'
import Revisor from './Revisor.jsx'
import Calendario from './Calendario.jsx'
import Ficha from './Ficha.jsx'
import Voz from './Voz.jsx'
import Galeria from './Galeria.jsx'
import Campanas from './Campanas.jsx'
import Agentes from './Agentes.jsx'
import Tablero from './Tablero.jsx'
import Redes from './Redes.jsx'
import BS67 from '../bs67/BS67.jsx'

const PANTALLAS = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'tablero', label: 'Tablero' },
  { id: 'preguntas', label: 'Necesito que me cuentes', cuenta: 'falta_info' },
  { id: 'revisor', label: 'Revisor', cuenta: 'revision' },
  { id: 'calendario', label: 'Calendario' },
  { id: 'ficha', label: 'Ficha de datos' },
  { id: 'voz', label: 'Tu voz' },
  { id: 'galeria', label: 'Galería' },
  { id: 'campanas', label: 'Campañas' },
  { id: 'redes', label: 'Redes' },
  { id: 'agentes', label: 'Agentes' },
]

function fechaConAnio() {
  const t = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export default function UpApp({ email, volver }) {
  const [pantalla, setPantalla] = useState(() => (new URLSearchParams(window.location.search).has('up_redes') ? 'redes' : 'hoy'))
  const [cuentas, setCuentas] = useState({})
  const [version, setVersion] = useState(0) // sube cuando BS67 cambia algo, para recargar la pantalla
  const [foco, setFoco] = useState(null) // { fecha, red, calendarioId } que abre la mesa de trabajo en Redes

  // Cuántos días esperan una respuesta y cuántas piezas quedaron en revisión, para el menú.
  const contar = useCallback(async () => {
    const { data } = await supabase.from('up_piezas').select('calendario_id,estado,fecha').in('estado', ['falta_info', 'revision'])
    setCuentas({
      falta_info: new Set((data || []).filter(p => p.estado === 'falta_info' && p.fecha >= hoyIso()).map(p => p.calendario_id)).size,
      revision: (data || []).filter(p => p.estado === 'revision').length,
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
          {pantalla === 'hoy' && <Hoy abrirCalendario={() => setPantalla('calendario')} abrirPreguntas={() => setPantalla('preguntas')} alCambiar={contar} />}
          {pantalla === 'tablero' && <Tablero irA={(destino, pieza) => { setFoco(destino === 'redes' ? pieza : null); setPantalla(destino) }} />}
          {pantalla === 'preguntas' && <Preguntas alCambiar={contar} />}
          {pantalla === 'revisor' && <Revisor alCambiar={contar} />}
          {pantalla === 'calendario' && <Calendario abrirEdicion={(fecha, red, calendarioId) => { setFoco({ fecha, red, calendarioId }); setPantalla('redes') }} />}
          {pantalla === 'ficha' && <Ficha />}
          {pantalla === 'voz' && <Voz />}
          {pantalla === 'galeria' && <Galeria />}
          {pantalla === 'campanas' && <Campanas />}
          {pantalla === 'redes' && <Redes foco={foco} />}
          {pantalla === 'agentes' && <Agentes />}
        </main>
      </div>
      <BS67 app="up" alCambiar={() => { setVersion(v => v + 1); contar() }} />
    </div>
  )
}
