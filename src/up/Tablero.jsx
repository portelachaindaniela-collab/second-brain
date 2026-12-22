import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { hoyIso, fechaLarga } from './fechas.js'
import { NOMBRE_RED } from './pipeline.js'
import { LogoRed } from './logos.jsx'
import { armarTablero, resumenTablero, adondeIr, desdeHechas, ESTADO_TAREA, DIAS_HECHAS } from './tablero.mjs'

const ESTADO_COLUMNA = { trabada: 'Trabado', trabajando: 'Trabajando', esperando: 'Con trabajo en la fila', libre: 'Sin trabajo' }
const BOTON = { preguntas: 'Responder', revisor: 'Revisar', redes: 'Abrir' }

function Tarea({ tarea, ir }) {
  const destino = adondeIr(tarea)
  return (
    <li className={`up-tarea t-${tarea.estado}`}>
      <div className="up-tarea-cab">
        <span><LogoRed red={tarea.red} />{NOMBRE_RED[tarea.red]} · {fechaLarga(tarea.fecha)}</span>
        <b>{tarea.trabajador === 'daniela' && tarea.estado === 'esperando' ? 'Te toca' : ESTADO_TAREA[tarea.estado]}</b>
      </div>
      <p>{tarea.pedido}</p>
      {tarea.nota && <p className="up-tarea-nota">{tarea.nota}</p>}
      {destino && <button className="up-btn" onClick={() => ir(destino, tarea)}>{BOTON[destino]}</button>}
    </li>
  )
}

function Columna({ col, ir }) {
  return (
    <section className={`up-col c-${col.estado}${col.proximamente ? ' c-pronto' : ''}${col.id === 'daniela' ? ' c-vos' : ''}`}>
      <div className="up-col-cab">
        <h3>{col.nombre}</h3>
        <span><i className={`up-led l-${col.estado}`} />{col.proximamente ? 'Próximamente' : col.id === 'daniela' && col.estado === 'esperando' ? 'Te toca' : ESTADO_COLUMNA[col.estado]}</span>
      </div>
      <p className="up-col-rol">{col.rol}</p>
      {!col.proximamente && (col.abiertas.length
        ? <ul>{col.abiertas.map(t => <Tarea key={t.id} tarea={t} ir={ir} />)}</ul>
        : <p className="up-col-vacia">{col.id === 'daniela' ? 'No tenés nada pendiente.' : 'Nada en la fila.'}</p>)}
      {!col.proximamente && <p className="up-col-pie">{col.hechas ? `${col.hechas} ${col.hechas === 1 ? 'tarea hecha' : 'tareas hechas'} en los últimos ${DIAS_HECHAS} días` : `Nada terminado en los últimos ${DIAS_HECHAS} días`}</p>}
    </section>
  )
}

export default function Tablero({ irA }) {
  const [tareas, setTareas] = useState(null)
  const [error, setError] = useState('')
  const [ahora, setAhora] = useState(() => Date.now())

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('up_tareas')
      .select('id,pieza_id,fecha,red,trabajador,estado,pedido,nota,empezada_at,terminada_at,up_piezas(calendario_id)')
      .or(`estado.neq.hecha,terminada_at.gte.${desdeHechas(hoyIso())}`)
      .order('fecha')
    if (error) { setError('No se pudo cargar el tablero: ' + error.message); return }
    setError('')
    setTareas(data || [])
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // En vivo: cuando un trabajador entrega o se traba, el tablero cambia sin recargar.
  useEffect(() => {
    const canal = supabase.channel('up-tablero')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'up_tareas' }, () => { cargar() })
      .subscribe()
    // Cada minuto se recalcula, para que una tarea que se colgó pase a trabada aunque no cambie nada en la base.
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => { supabase.removeChannel(canal); clearInterval(reloj) }
  }, [cargar])

  if (error) return <p role="alert" className="up-error">{error}</p>
  if (!tareas) return <p className="up-vacio">Cargando…</p>

  const columnas = armarTablero(tareas, hoyIso(), ahora)
  const ir = (destino, t) => irA(destino, { fecha: t.fecha, red: t.red, calendarioId: t.up_piezas?.calendario_id })

  return (
    <>
      <div className="up-enc">
        <div className="up-antetitulo">Tablero · quién está haciendo qué</div>
        <h2 className="up-titular-1">{resumenTablero(columnas)}</h2>
        <p className="up-bajada">Cada trabajador hace su parte y le pasa la pieza al siguiente. Lo trabado aparece primero, con el motivo.</p>
      </div>
      <div className="up-tablero">
        {columnas.map(c => <Columna key={c.id} col={c} ir={ir} />)}
      </div>
    </>
  )
}
