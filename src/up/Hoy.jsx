import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { LogoRed } from './logos.jsx'
import { resumenAdjuntos } from './adjuntos.mjs'
import { hoyIso, partesFecha, fechaLarga } from './fechas.js'
import { vencida } from '../../supabase/functions/up-publicador/logic.mjs'
import { correrPipeline, ESTADOS, NOMBRE_RED, REDES_AUTOMATICAS, estadoVisible } from './pipeline.js'
import { conResaltados } from './resaltar.jsx'

const CAMPOS_PIEZA = 'id,calendario_id,fecha,red,adjuntos,texto,estado,pregunta,motivo_revision,problemas,intentos_revision,assets,assets_texto,url_publicada,error_publicacion,formato:contenido->>formato'

// Las placas del carrusel o el video del reel. El diseñador los arma con la plantilla cada 15 minutos; si el texto
// cambió, los vuelve a armar.
function Placas({ pieza }) {
  const reel = pieza.formato === 'reel'
  if ((pieza.formato !== 'carrusel' && !reel) || !pieza.texto) return null
  if (pieza.assets_texto !== pieza.texto) return <p className="up-aviso-nota">El diseñador está armando {reel ? 'el video' : 'las placas'} con este texto. Volvé a esta pantalla en unos minutos para {reel ? 'verlo' : 'verlas'}.</p>
  if (!pieza.assets?.length) return <p className="up-aviso-nota up-aviso-error">{reel ? 'El diseñador no encontró escenas en el texto. Cada una tiene que empezar con «Escena 1.», «Escena 2.»…' : 'El diseñador no encontró placas en el texto. Cada una tiene que empezar con «Placa 1.», «Placa 2.»…'}</p>
  if (reel) return <div className="up-placas"><video src={pieza.assets[0]} controls playsInline preload="metadata" /></div>
  return (
    <div className="up-placas">
      {pieza.assets.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Placa ${i + 1} de ${pieza.assets.length}`} loading="lazy" /></a>)}
    </div>
  )
}

// Qué pasa con una pieza aprobada: si sale sola y cuándo, o qué falta para que salga.
function cuandoSale(red, pieza, envio) {
  if (!REDES_AUTOMATICAS.includes(red)) return `La publicación automática en ${NOMBRE_RED[red]} llega más adelante: publicalo vos y tocá Publicado.`
  if (pieza.fecha !== hoyIso()) return vencida(pieza, hoyIso()) ? `Ese día ya pasó: sale solo en el próximo horario libre de ${NOMBRE_RED[red]}.` : 'Ese día ya pasó hace más de una semana, así que no sale solo: publicalo vos y tocá Publicado.'
  if (!envio?.conectada) return `Para que salga solo, conectá ${NOMBRE_RED[red]} en Redes.`
  if (!envio.hora) return `Para que salga solo, elegí un horario para ${NOMBRE_RED[red]} en Redes.`
  return `Sale solo hoy a las ${envio.hora} en ${NOMBRE_RED[red]}.`
}

// Una pieza del día con sus acciones: editar el texto, aprobar y marcar como publicada.
function Pieza({ red, pieza, principal, titulo, guardar, envio }) {
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  const [ocupada, setOcupada] = useState(false)
  const texto = pieza?.texto || ''
  // Con las placas (o el video) armados, el texto ya se lee ahí: abajo va solo el caption.
  const placasListas = ['carrusel', 'reel'].includes(pieza?.formato) && pieza.assets?.length > 0 && pieza.assets_texto === texto && !pieza.problemas?.length
  const parrafos = (placasListas ? texto.split(/^Caption:[ \t]*$/m)[1] || '' : texto).split(/\n{2,}/).filter(Boolean)

  async function cambiar(cambios) {
    setOcupada(true)
    const ok = await guardar(pieza.id, cambios)
    setOcupada(false)
    if (ok) setEditando(false)
  }

  return (
    <article className={principal ? 'up-nota up-nota-principal' : 'up-nota'}>
      <div className="up-vol"><LogoRed red={red} />{NOMBRE_RED[red]}{pieza && <span className={`up-estado e-${estadoVisible(pieza)}`}>{ESTADOS[estadoVisible(pieza)]}</span>}</div>
      {titulo && (principal ? <h2 className="up-titular-1">{titulo}</h2> : <h3 className="up-titular-3">{titulo}</h3>)}
      {pieza?.estado === 'falta_info' && pieza.pregunta && <p className="up-aviso-nota"><b>Falta un dato.</b> {pieza.pregunta}</p>}
      {pieza?.estado === 'error' && <p className="up-aviso-nota up-aviso-error"><b>No se pudo generar.</b> {pieza.motivo_revision}</p>}
      {pieza?.error_publicacion && <p className="up-aviso-nota up-aviso-error"><b>No se pudo publicar.</b> {pieza.error_publicacion}</p>}
      {pieza?.estado === 'aprobado' && !pieza.error_publicacion && <p className="up-aviso-nota up-aviso-ok">{cuandoSale(red, pieza, envio)}</p>}
      {pieza?.estado === 'publicado' && pieza.url_publicada && <p className="up-aviso-nota up-aviso-ok">Publicado. <a href={pieza.url_publicada} target="_blank" rel="noreferrer">Ver en {NOMBRE_RED[red]}</a></p>}
      {pieza?.estado === 'revision' && pieza.motivo_revision && (
        <div className="up-aviso-nota"><b>El revisor marcó{pieza.intentos_revision ? ` (después de ${pieza.intentos_revision} ${pieza.intentos_revision === 1 ? 'corrección' : 'correcciones'})` : ''}:</b>
          <ul>{pieza.motivo_revision.split('\n').map((m, i) => <li key={i}>{m}</li>)}</ul>
        </div>
      )}
      {pieza?.adjuntos?.length > 0 && <p className="up-adjuntos-nota">Adjunto: {resumenAdjuntos(pieza.adjuntos)}{red === 'linkedin' ? ' (sale con el post)' : ' (bajalo desde Redes para publicarlo)'}.</p>}
      {pieza && !editando && <Placas pieza={pieza} />}
      {editando ? (
        <textarea className="up-editor" value={borrador} onChange={e => setBorrador(e.target.value)} rows={Math.max(8, borrador.split('\n').length + 2)} aria-label={`Texto de ${NOMBRE_RED[red]}`} />
      ) : parrafos.length > 0 ? (
        <div className={principal ? 'up-cuerpo-nota capital' : 'up-cuerpo-nota'}>{parrafos.map((p, i) => <p key={i}>{conResaltados(p, pieza.problemas)}</p>)}</div>
      ) : pieza?.estado !== 'falta_info' && pieza?.estado !== 'error' && (
        <p className="up-vacio">Todavía no hay borrador para {NOMBRE_RED[red]}. Los agentes lo escriben cada mañana.</p>
      )}
      {pieza && (texto || editando) && pieza.estado !== 'publicado' && (
        <div className="up-acciones">
          {editando ? (
            <>
              <button className="up-btn" disabled={ocupada} onClick={() => setEditando(false)}>Cancelar</button>
              <button className="up-btn up-btn-p" disabled={ocupada || !borrador.trim()} onClick={() => cambiar({ texto: borrador.trim(), estado: pieza.estado === 'aprobado' ? 'aprobado' : 'pendiente', problemas: null, motivo_revision: null, error_publicacion: null })}>Guardar</button>
            </>
          ) : (
            <>
              <button className="up-btn" disabled={ocupada} onClick={() => { setBorrador(texto); setEditando(true) }}>Editar</button>
              {pieza.estado === 'aprobado'
                ? <button className={pieza.error_publicacion ? 'up-btn' : 'up-btn up-btn-p'} disabled={ocupada} onClick={() => cambiar({ estado: 'publicado', error_publicacion: null })}>Publicado</button>
                : <button className="up-btn up-btn-p" disabled={ocupada} onClick={() => cambiar({ estado: 'aprobado' })}>Aprobar</button>}
              {pieza.error_publicacion && <button className="up-btn up-btn-p" disabled={ocupada} onClick={() => cambiar({ error_publicacion: null })}>Reintentar</button>}
            </>
          )}
        </div>
      )}
    </article>
  )
}

export default function Hoy({ abrirCalendario, abrirPreguntas, alCambiar }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [generando, setGenerando] = useState(false)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    const hoy = hoyIso()
    const [cal, pie, hor, con] = await Promise.all([
      supabase.from('up_calendario').select('id,fecha,tema_semana,tema_dia,redes,formato_instagram,tema_instagram,fotos_propias,salteado').order('fecha').order('created_at'),
      // Las preguntas de días que ya pasaron no se muestran: ese post ya no sale.
      supabase.from('up_piezas').select(CAMPOS_PIEZA).or(`fecha.eq.${hoy},and(estado.eq.falta_info,fecha.gte.${hoy})`),
      supabase.from('up_horarios').select('red,hora'),
      supabase.rpc('up_mis_conexiones'),
    ])
    if (cal.error || pie.error) { setError('No se pudo cargar el día: ' + (cal.error || pie.error).message); return }
    // Para cada red: si está conectada y a qué hora sale lo aprobado (lo configura la pantalla Redes).
    const envio = {}
    for (const red of REDES_AUTOMATICAS) {
      envio[red] = { conectada: (con.data || []).some(c => c.red === red), hora: (hor.data || []).find(h => h.red === red)?.hora?.slice(0, 5) ?? null }
    }
    setDatos({ dias: cal.data || [], piezas: pie.data || [], envio })
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function guardar(id, cambios) {
    const { data, error } = await supabase.from('up_piezas').update(cambios).eq('id', id).select(CAMPOS_PIEZA).single()
    if (error) { setAviso('No se pudo guardar: ' + error.message); return false }
    setAviso('')
    setDatos(d => ({ ...d, piezas: d.piezas.map(p => (p.id === id ? data : p)) }))
    alCambiar?.()
    return true
  }

  // Corre los agentes para una publicación de hoy. "Generar" completa lo que falta; "Volver a generar" reescribe lo que
  // todavía no aprobaste.
  async function generar(regenerar, calendarioId) {
    setGenerando(calendarioId); setAviso('')
    const mensaje = await correrPipeline(hoyIso(), regenerar, calendarioId)
    setGenerando(false)
    setAviso(mensaje)
    await cargar()
    alCambiar?.()
  }

  if (error) return <p role="alert" className="up-error">{error}</p>
  if (!datos) return <p className="up-vacio">Cargando…</p>

  const hoy = hoyIso()
  // Hoy puede haber varias publicaciones; las salteadas no se muestran.
  const delDia = datos.dias.filter(d => d.fecha === hoy && !d.salteado)
  const proximos = datos.dias.filter(d => d.fecha > hoy).slice(0, 4)
  const preguntas = datos.piezas.filter(p => p.estado === 'falta_info' && p.pregunta)
  const pasados = datos.dias.filter(d => d.fecha <= hoy).length
  const piezasDe = d => datos.piezas.filter(p => p.calendario_id === d.id)

  return (
    <div className="up-portada">
      <div className="up-portada-principal">
        {delDia.length ? (
          <>
            {aviso && <p role="alert" className="up-error">{aviso}</p>}
            {delDia.map((dia, i) => {
              const piezasHoy = piezasDe(dia)
              const pieza = red => piezasHoy.find(p => p.red === red)
              const conTexto = piezasHoy.some(p => p.texto)
              return (
                <div key={dia.id} className={i ? 'up-portada-otra' : undefined}>
                  <div className="up-antetitulo up-antetitulo-acciones">{fechaLarga(hoy)} · Semana «{dia.tema_semana}»{delDia.length > 1 && ` · ${i + 1} de ${delDia.length}`}
                    <button className="up-btn" disabled={!!generando} onClick={() => generar(conTexto, dia.id)}>{generando === dia.id ? 'Generando…' : conTexto ? 'Volver a generar' : 'Generar borradores'}</button>
                  </div>
                  <div className="up-portada-notas">
                    {dia.redes.includes('linkedin') && <Pieza red="linkedin" principal titulo={dia.tema_dia} pieza={pieza('linkedin')} guardar={guardar} envio={datos.envio.linkedin} />}
                    <div className="up-portada-segunda">
                      {dia.redes.includes('x') && <Pieza red="x" principal={!dia.redes.includes('linkedin')} titulo={dia.redes.includes('linkedin') ? undefined : dia.tema_dia} pieza={pieza('x')} guardar={guardar} envio={datos.envio.x} />}
                      {dia.redes.includes('instagram') && dia.formato_instagram !== 'ninguno' && (
                        <Pieza red="instagram" titulo={dia.tema_instagram || (dia.redes.length === 1 ? dia.tema_dia : undefined)} pieza={pieza('instagram')} guardar={guardar} envio={datos.envio.instagram} />
                      )}
                      {dia.redes.includes('youtube') && <Pieza red="youtube" titulo={dia.redes.length === 1 ? dia.tema_dia : undefined} pieza={pieza('youtube')} guardar={guardar} envio={datos.envio.youtube} />}
                    </div>
                  </div>
                </div>
              )
            })}
          </>
        ) : (
          <div className="up-enc">
            <div className="up-antetitulo">{fechaLarga(hoy)}</div>
            <h2 className="up-titular-1">{datos.dias.some(d => d.fecha === hoy) ? 'Hoy salteaste las publicaciones' : 'Hoy no hay publicación en el calendario'}</h2>
            {proximos[0] && <p className="up-bajada">La próxima es el {fechaLarga(proximos[0].fecha).toLowerCase()}: {proximos[0].tema_dia}.</p>}
          </div>
        )}
      </div>

      <aside className="up-portada-lateral">
        <section className="up-recuadro">
          <div className="up-vol">Necesito que me cuentes{preguntas.length > 0 && <button className="up-link" onClick={abrirPreguntas}>Responder</button>}</div>
          {preguntas.length === 0
            ? <p className="up-vacio">No hay preguntas pendientes.</p>
            : [...new Map(preguntas.map(p => [p.calendario_id, p])).values()].map(p => <p key={p.id} className="up-pregunta"><b>{fechaLarga(p.fecha)}.</b> {p.pregunta}</p>)}
        </section>
        <section className="up-recuadro">
          <div className="up-vol">Avance del calendario</div>
          <div className="up-cifra">{pasados}<span>de {datos.dias.length} días ya pasaron</span></div>
          <div className="up-barra"><i style={{ width: `${datos.dias.length ? Math.round(pasados * 100 / datos.dias.length) : 0}%` }} /></div>
        </section>
        <section className="up-recuadro">
          <div className="up-vol">Próximos días<button className="up-link" onClick={abrirCalendario}>Calendario</button></div>
          {proximos.length === 0 ? <p className="up-vacio">No hay más días cargados.</p> : proximos.map(d => {
            const f = partesFecha(d.fecha)
            return (
              <div key={d.id} className="up-breve">
                <div className="up-breve-fecha">{f.dia}<b>{f.numero}</b></div>
                <div>
                  <h4>{d.tema_dia}</h4>
                  <div className="up-breve-redes"><LogoRed red="linkedin" /><LogoRed red="x" /><LogoRed red="instagram" apagado={!d.redes.includes('instagram')} /><LogoRed red="youtube" apagado={!d.redes.includes('youtube')} /></div>
                </div>
              </div>
            )
          })}
        </section>
      </aside>
    </div>
  )
}
