import { useState } from 'react'
import { supabase } from '../supabase.js'
import Hoy from './Hoy.jsx'
import Piezas from './Piezas.jsx'
import Publicadas from './Publicadas.jsx'
import Ideas from './Ideas.jsx'
import { copiarSimple } from './copiar.js'

const PANTALLAS = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'piezas', label: 'Piezas' },
  { id: 'publicadas', label: 'Publicadas' },
  { id: 'ideas', label: 'Ideas' },
]

export default function UpApp({ email, volver }) {
  const [pantalla, setPantalla] = useState('hoy')
  const [pieza, setPieza] = useState(null) // { material, pieza } que se abre al entrar a Piezas desde Hoy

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
          <h1>UP</h1>
          <nav className="up-secc">
            {PANTALLAS.map(p => (
              <button key={p.id} className={pantalla === p.id ? 'on' : ''} aria-current={pantalla === p.id ? 'page' : undefined} onClick={() => { setPieza(null); setPantalla(p.id) }}>{p.label}</button>
            ))}
          </nav>
        </header>
        <main className="up-cuerpo" onCopy={copiarSimple}>
          {pantalla === 'hoy' && <Hoy abrirPieza={p => { setPieza(p); setPantalla('piezas') }} />}
          {pantalla === 'piezas' && <Piezas inicial={pieza} />}
          {pantalla === 'publicadas' && <Publicadas />}
          {pantalla === 'ideas' && <Ideas />}
        </main>
      </div>
    </div>
  )
}
