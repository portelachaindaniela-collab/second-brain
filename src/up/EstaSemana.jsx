import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { hoyIso, partesFecha } from './fechas.js'
import { correrPipeline, NOMBRE_RED, REDES_AUTOMATICAS } from './pipeline.js'
import { postsDeX } from './edicion.mjs'
import { lunesDe, semanaVisible, tituloSemana, redesDelDia, estadoRed, proximoPaso, contar, lista } from './semana.mjs'

const CAMPOS = 'id,calendario_id,fecha,red,texto,estado,pregunta,respuesta,motivo_revision,error_publicacion'
const CONTADORES = [['necesita', 'Te necesitan'], ['lista', 'Listas para aprobar'], ['programada', 'Programadas'], ['publicada', 'Publicadas']]

// Un día de la semana: en qué está cada red y un solo botón principal, el próximo paso.
function Dia({ dia, piezas, estados, abrir, alCambiar }) {
  const redes = redesDelDia(dia)
  const [respuesta, setRespuesta] = useState(piezas.find(p => p.estado === 'falta_info')?.respuesta || '')
  const [ocupado, setOcupado] = useState('')
  const [aviso, setAviso] = useState('')
  const paso = proximoPaso(redes, piezas, estados)
  const pieza = red => piezas.find(p => p.red === red)
  const del = pieza(paso.red)
  const necesita = redes.some(r => estados[r].grupo === 'necesita')
  const f = partesFecha(dia.fecha)

  async function hacer(nombre, accion) {
    setOcupado(nombre); setAviso('')
    const mensaje = await accion()
    setOcupado('')
    if (mensaje) setAviso(mensaje)
    alCambiar()
  }
  const cambiar = cambios => hacer('pieza', async () => {
    const { error } = await supabase.from('up_piezas').update(cambios).eq('id', del.id)
    return error && 'No se pudo guardar: ' + error.message
  })
  const generar = () => hacer('generar', () => correrPipeline(dia.fecha, false, dia.id))
  const responder = () => hacer('responder', async () => {
    const ids = piezas.filter(p => p.estado === 'falta_info').map(p => p.id)
    const { error } = await supabase.from('up_piezas').update({ respuesta: respuesta.trim() }).in('id', ids)
    if (error) return 'No se pudo guardar la respuesta: ' + error.message
    return correrPipeline(dia.fecha, false, dia.id)
  })
  // Lo que no llegó a aprobarse se borra: ese día no se publica.
  const saltear = () => hacer('saltear', async () => {
    const { error } = await supabase.from('up_calendario').update({ salteado: true }).eq('id', dia.id)
    if (error) return 'No se pudo saltear el día: ' + error.message
    const { error: e } = await supabase.from('up_piezas').delete().eq('calendario_id', dia.id).not('estado', 'in', '(aprobado,publicado)')
    return e && 'Se salteó el día, pero no se pudieron borrar sus borradores: ' + e.message
  })

  const esperan = redes.filter(r => pieza(r)?.estado === 'falta_info').map(r => NOMBRE_RED[r])
  const marcas = (del?.motivo_revision || '').split('\n').filter(Boolean)
  const nombre = NOMBRE_RED[paso.red]
  const aprobar = paso.red === 'x' && postsDeX(del?.texto).length > 1 ? 'Aprobar el hilo de X' : `Aprobar ${nombre}`
  const abrirla = <button className="up-semana-abrir" onClick={() => abrir(dia, paso.red)}>Abrir la publicación</button>

  return (
    <article className={`up-semana-dia${necesita ? ' necesita' : ''}`}>
      <div className="up-semana-fecha">{f.dia}<b>{f.numero}</b>{f.mes}</div>
      <div className="up-semana-centro">
        <h3>{dia.tema_dia}</h3>
        {paso.tipo === 'responder' ? (
          <>
            <div className="up-semana-necesita">Te necesita · {lista(esperan)} {esperan.length > 1 ? 'esperan' : 'espera'} una respuesta</div>
            <label className="up-semana-pregunta">{pieza(paso.red).pregunta}
              <textarea className="up-editor" rows={2} value={respuesta} onChange={e => setRespuesta(e.target.value)} placeholder="Escribí la respuesta acá" />
            </label>
          </>
        ) : paso.tipo === 'revisar' ? (
          <>
            <div className="up-semana-necesita">{del.estado === 'error' ? `Te necesita · No se pudo generar ${nombre}` : `Te necesita · El revisor marcó ${marcas.length || 1} ${marcas.length > 1 ? 'cosas' : 'cosa'} en ${nombre}`}</div>
            {marcas.length > 0 && <div className="up-semana-marca">{marcas.map((m, i) => <p key={i}>{m}</p>)}</div>}
          </>
        ) : (
          <div className="up-semana-redes">
            {redes.map(r => <span key={r} className={`g-${estados[r].grupo}`}>{NOMBRE_RED[r]} · {estados[r].texto}</span>)}
          </div>
        )}
        {paso.tipo === 'reintentar' && del.error_publicacion && <p className="up-semana-detalle">{del.error_publicacion}</p>}
        {aviso && <p role="alert" className="up-error">{aviso}</p>}
      </div>
      <div className="up-semana-acciones">
        {paso.tipo === 'responder' && <>
          <button className="up-btn up-btn-p" disabled={!!ocupado || !respuesta.trim()} onClick={responder}>{ocupado === 'responder' ? 'Escribiendo…' : 'Responder y escribir'}</button>
          <button className="up-semana-abrir" disabled={!!ocupado} onClick={saltear}>{ocupado === 'saltear' ? 'Salteando…' : 'Saltear este día'}</button>
        </>}
        {paso.tipo === 'revisar' && <button className="up-btn up-btn-p" onClick={() => abrir(dia, paso.red)}>{del.estado === 'error' ? 'Abrir la publicación' : 'Ver la marca'}</button>}
        {paso.tipo === 'aprobar' && <><button className="up-btn up-btn-p" disabled={!!ocupado} onClick={() => cambiar({ estado: 'aprobado' })}>{aprobar}</button>{abrirla}</>}
        {paso.tipo === 'publicar' && <><button className="up-btn up-btn-p" disabled={!!ocupado} onClick={() => cambiar({ estado: 'publicado', error_publicacion: null })}>Ya publiqué {nombre}</button>{abrirla}</>}
        {paso.tipo === 'reintentar' && <><button className="up-btn up-btn-p" disabled={!!ocupado} onClick={() => cambiar({ error_publicacion: null })}>Reintentar {nombre}</button>
          <button className="up-semana-abrir" disabled={!!ocupado} onClick={() => cambiar({ estado: 'publicado', error_publicacion: null })}>Ya lo publiqué yo</button></>}
        {paso.tipo === 'generar' && <><button className="up-btn up-btn-p" disabled={!!ocupado} onClick={generar}>{ocupado === 'generar' ? 'Generando…' : 'Generar borradores'}</button>{abrirla}</>}
        {paso.tipo === 'abrir' && <button className="up-btn up-btn-p" onClick={() => abrir(dia, paso.red)}>Abrir la publicación</button>}
      </div>
    </article>
  )
}

// Esta semana: todos los días, ordenados por fecha, con lo que te necesita marcado. Reemplaza a Hoy, Necesito que me
// cuentes y Revisor.
export default function EstaSemana({ abrirPublicacion, abrirCalendario, alCambiar }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const hoy = hoyIso()
    const [cal, pie, hor, con] = await Promise.all([
      supabase.from('up_calendario').select('id,fecha,tema_dia,redes,formato_instagram,salteado').gte('fecha', lunesDe(hoy)).order('fecha').order('created_at'),
      supabase.from('up_piezas').select(CAMPOS).gte('fecha', lunesDe(hoy)),
      supabase.from('up_horarios').select('red,hora'),
      supabase.rpc('up_mis_conexiones'),
    ])
    if (cal.error || pie.error) { setError('No se pudo cargar la semana: ' + (cal.error || pie.error).message); return }
    const envio = {}
    for (const red of REDES_AUTOMATICAS) {
      envio[red] = { conectada: (con.data || []).some(c => c.red === red), hora: (hor.data || []).find(h => h.red === red)?.hora?.slice(0, 5) ?? null }
    }
    setDatos({ dias: cal.data || [], piezas: pie.data || [], envio })
  }, [])

  useEffect(() => { cargar() }, [cargar])

  if (error) return <p role="alert" className="up-error">{error}</p>
  if (!datos) return <p className="up-vacio">Cargando…</p>

  const hoy = hoyIso()
  const semana = semanaVisible(datos.dias, hoy)
  if (!semana) return (
    <div className="up-enc">
      <h2 className="up-titular-1">No hay publicaciones para adelante</h2>
      <p className="up-bajada">Cargá los próximos días en el <button className="up-semana-abrir" onClick={abrirCalendario}>Calendario</button>.</p>
    </div>
  )

  const piezasDe = d => datos.piezas.filter(p => p.calendario_id === d.id)
  const estadosDe = d => Object.fromEntries(redesDelDia(d).map(r => [r, estadoRed(piezasDe(d).find(p => p.red === r), d.fecha, hoy, datos.envio[r], REDES_AUTOMATICAS.includes(r))]))
  const cuenta = contar(semana.dias.flatMap(d => Object.values(estadosDe(d))))
  // Lo de más adelante aparece solo si ya te necesita (una pregunta del investigador, una marca del revisor).
  const despues = semana.despues.filter(d => Object.values(estadosDe(d)).some(e => e.grupo === 'necesita'))
  const abrir = (d, red) => abrirPublicacion(d.fecha, red, d.id)
  const recargar = () => { cargar(); alCambiar?.() }
  const dia = d => <Dia key={d.id} dia={d} piezas={piezasDe(d)} estados={estadosDe(d)} abrir={abrir} alCambiar={recargar} />

  return (
    <div className="up-semana">
      <div className="up-semana-enc">
        <h2>{tituloSemana(semana.dias)}</h2>
        <p>Ordenado por día. Arriba, lo que te necesita.</p>
      </div>
      <div className="up-semana-cuentas">
        {CONTADORES.map(([g, label]) => <div key={g} className={`g-${g}`}><b>{cuenta[g]}</b>{label}</div>)}
      </div>
      {semana.dias.map(dia)}
      {despues.length > 0 && <>
        <div className="up-semana-mas">Más adelante, ya te necesitan</div>
        {despues.map(dia)}
      </>}
    </div>
  )
}
