import { useCallback, useEffect, useState } from 'react'
import { supabase, hora } from '../supabase.js'
import ResumenDiario from './ResumenDiario.jsx'
import { unirRepetidos, diasDelEvento } from '../eventosUnicos.mjs'
import { Bloques, Bloque, Pie } from '../estructura.jsx'
import { mailsImportantes, resumenDiarioLinea } from '../hoyCifras.mjs'
import { AGENTES_MARIA, avisosDeMaria, tareasEstancadasIds, haceCuantoConsolidado } from '../avisos.mjs'
import { inicioDelDia, porDia, sitiosRevisados } from '../hoyGraficos.mjs'
import { fraseDelDia } from '../mapaHoy.mjs'
import { ProximosDias, Sitios, MailSinLeer, Tareas } from './HoyGraficos.jsx'
import { Mapa, Bitacora, Tripulacion } from './HoyMapa.jsx'
import './Panorama.css'

const DIA_MS = 86_400_000

function inicioDia() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}
function finDia(masDias = 0) {
  const d = new Date()
  d.setHours(23, 59, 59, 999)
  return new Date(d.getTime() + masDias * DIA_MS)
}

const PUSH_SOPORTADO = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// Lo que consolida María (sitios, tareas quietas, Google), en texto claro. Lo que está bien va en una sola línea.
function Avisos({ avisos, enOrden, cargando }) {
  return <>
    {!cargando && avisos.length === 0 && enOrden.length === 0 && <p className="empty-state">María todavía no consolidó nada.</p>}
    {avisos.length > 0 && <ul className="avisos-lista">
      {avisos.map(a => <li key={a.texto} className={`aviso-${a.nivel}`}>
        <span className="aviso-punto" aria-hidden="true" />
        <div>
          <p className="aviso-texto">{a.texto}</p>
          {a.detalles.map(d => <p key={d} className="aviso-detalle">{d}</p>)}
        </div>
      </li>)}
    </ul>}
    {enOrden.length > 0 && <p className="avisos-en-orden">En orden: {enOrden.join(' · ')}</p>}
  </>
}

export default function Hoy({ proyectos, revision, ownerId, abrirProyecto, abrirMail, abrirBandeja, abrirCalendario, irA }) {
  const [eventos, setEventos] = useState([])
  const [semana, setSemana] = useState([])
  const [corridas, setCorridas] = useState([])
  const [trabajadores, setTrabajadores] = useState([])
  const [notas, setNotas] = useState({})
  const [tareas, setTareas] = useState([])
  const [tareasTotal, setTareasTotal] = useState(0)
  const [mails, setMails] = useState([])
  const [reportes, setReportes] = useState([])
  const [proyectoDeTarea, setProyectoDeTarea] = useState({})
  const [ahora, setAhora] = useState(() => Date.now())
  const [reglas, setReglas] = useState([])
  const [suscripcion, setSuscripcion] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let vivo = true
    async function cargar() {
      setCargando(true)
      const hace24 = new Date(Date.now() - DIA_MS).toISOString()
      const [ev, ta, ma, ag, co, tr, po, cu, me, ap] = await Promise.all([
        supabase.from('calendar_events').select('id,title,starts_at,ends_at,project_id,all_day')
          .gte('starts_at', new Date(inicioDia().getTime() - 86400000).toISOString()).lte('starts_at', finDia(6).toISOString())
          .order('starts_at', { ascending: true }),
        supabase.from('tasks').select('id,title,project_id,status', { count: 'exact' }).eq('done', false).order('touched_at', { ascending: true }).limit(300),
        supabase.from('emails').select('id,gmail_id,subject,from_name,from_addr,received_at,is_unread').eq('is_unread', true).order('received_at', { ascending: false }).limit(200),
        supabase.from('process_reports').select('id,agente,estado,resumen,detalle,iniciado_at').in('agente', AGENTES_MARIA).order('iniciado_at', { ascending: false }).limit(20),
        supabase.from('trabajos_corridas').select('trabajador,estado,iniciado_at').gte('iniciado_at', hace24).limit(2000),
        supabase.from('trabajadores').select('clave,nombre,color,activo').order('nombre'),
        supabase.from('eventos').select('id', { count: 'exact', head: true }).eq('estado', 'anotado').gte('inicio_at', new Date().toISOString()),
        supabase.from('cursos').select('id', { count: 'exact', head: true }).eq('estado', 'en_curso'),
        supabase.from('metric_posts').select('metricas').limit(100),
        supabase.from('aprendizaje_resumenes').select('ideas').order('semana', { ascending: false }).limit(1),
      ])
      if (!vivo) return
      const fallos = [ev, ta, ma, ag].filter(r => r.error)
      if (fallos.length) setError('No se pudo cargar parte del resumen. Entrá a Mail o Calendario para reintentar.')
      const hoy = inicioDia().toLocaleDateString('sv-SE')
      const unidos = unirRepetidos(ev.data || [])
      setEventos(unidos.filter(e => { const [desde, hasta] = diasDelEvento(e); return desde <= hoy && hoy <= hasta }))
      setSemana(unidos.filter(e => diasDelEvento(e)[0] > hoy))
      setCorridas(co.data || [])
      setTrabajadores(tr.data || [])
      // Lo que dice el cartel de cada isla. Si un dato no llegó, el cartel va solo con el nombre.
      const vistas = (me.data || []).reduce((s, p) => s + (Number(p.metricas?.vistas) || 0), 0)
      const ideas = ap.data?.[0]?.ideas?.length
      setNotas({
        eventos: po.error ? '' : `${po.count ?? 0} por evaluar`,
        cursos: cu.error ? '' : `${cu.count ?? 0} en curso`,
        metricas: vistas ? `${vistas.toLocaleString('es-AR')} vistas` : '',
        aprendizaje: ideas ? `${ideas} ${ideas === 1 ? 'idea' : 'ideas'}` : '',
      })
      setTareas(ta.data || [])
      setTareasTotal(ta.count ?? (ta.data || []).length)
      setMails(ma.data || [])
      setReportes(ag.data || [])
      // María guarda las tareas quietas sin proyecto: se busca de qué proyecto es cada una.
      const ids = tareasEstancadasIds(ag.data)
      const { data: deProyecto } = ids.length ? await supabase.from('tasks').select('id,project_id').in('id', ids) : { data: [] }
      if (!vivo) return
      setProyectoDeTarea(Object.fromEntries((deProyecto || []).map(t => [t.id, t.project_id])))
      setAhora(Date.now())
      setCargando(false)
    }
    cargar()
    return () => { vivo = false }
  }, [revision])

  // Lo que muestra la línea del pie (y las reglas que definen qué mail es importante).
  const cargarConfiguracion = useCallback(async () => {
    const [re, su] = await Promise.all([
      supabase.from('mail_reglas').select('tipo,patron').eq('owner_id', ownerId),
      PUSH_SOPORTADO
        ? supabase.from('push_subscriptions').select('id,hora_local').eq('owner_id', ownerId).eq('activo', true).maybeSingle()
        : Promise.resolve({ data: null }),
    ])
    setReglas(re.data || [])
    setSuscripcion(su.data || null)
  }, [ownerId])
  useEffect(() => { cargarConfiguracion() }, [cargarConfiguracion])

  // Para que "consolidado hace X min" no quede viejo con la pantalla abierta.
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(reloj)
  }, [])

  function colorDe(projectId) {
    return proyectos.find(p => p.id === projectId)?.color || '#71717a'
  }

  const hoyTexto = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
  const importantes = mailsImportantes(mails, reglas)
  const { avisos, enOrden, consolidado_at } = avisosDeMaria(reportes, { proyectoDeTarea, proyectos, ahora })
  const hoyMs = inicioDelDia(ahora)
  const diasQueVienen = porDia([...eventos, ...semana], e => e.starts_at, hoyMs, 7)
  diasQueVienen[0].n = eventos.length
  const mailsPorDia = porDia(mails, m => m.received_at, hoyMs - 6 * DIA_MS, 7)
  const quietas = tareasEstancadasIds(reportes).length
  // Primero los importantes; si no llegan a tres, los más nuevos.
  const mailsArriba = [...importantes, ...mails.filter(m => !importantes.includes(m))].slice(0, 3)
  const notasIslas = { ...notas, proyecto: `${tareasTotal} ${tareasTotal === 1 ? 'tarea' : 'tareas'}` }
  const abrirIsla = id => id === 'proyecto' ? (proyectos[0] ? abrirProyecto(proyectos[0].id) : irA('flujo')) : irA(id)

  return (
    <div>
      <div className="hoy-escena">
        <Mapa titulo={hoyTexto[0].toUpperCase() + hoyTexto.slice(1)} frase={cargando ? 'Cargando tu día…' : fraseDelDia({ eventos, tareas: tareasTotal, mails: mails.length, ahora, hora })}
          eventos={eventos} ahora={ahora} notas={cargando ? {} : notasIslas} abrirIsla={abrirIsla} abrirCalendario={abrirCalendario} />
        <Bitacora cargando={cargando} hoy={eventos} tareas={tareas.slice(0, 4)} mails={mailsArriba} proximos={semana.slice(0, 4)} proyectos={proyectos} ahora={ahora} colorDe={colorDe}
          abrirProyecto={abrirProyecto} abrirMail={abrirMail} abrirBandeja={abrirBandeja} abrirCalendario={abrirCalendario} />
        {trabajadores.length > 0 && <Tripulacion trabajadores={trabajadores} corridas={corridas} ahora={ahora} abrir={() => irA('trabajadores')} />}
      </div>

      {error && <p className="feedback-error" role="alert">{error}</p>}
      {(avisos.length > 0 || (!cargando && enOrden.length === 0)) && <Bloques>
        <Bloque titulo="Avisos" ancho="completo" accion={consolidado_at && <span className="bloque-nota">{haceCuantoConsolidado(consolidado_at, ahora)}</span>}>
          <Avisos avisos={avisos} enOrden={enOrden} cargando={cargando} />
        </Bloque>
      </Bloques>}

      <Bloques>
        <Bloque titulo="Próximos 7 días" accion={<span className="bloque-nota">eventos por día</span>}>
          <ProximosDias dias={diasQueVienen} />
        </Bloque>
        <Bloque titulo="Sitios" accion={consolidado_at && <span className="bloque-nota">{haceCuantoConsolidado(consolidado_at, ahora)}</span>}>
          <Sitios sitios={sitiosRevisados(reportes)} enOrden={avisos.length ? [] : enOrden.filter(e => !/sitio/i.test(e))} />
        </Bloque>
        <Bloque titulo="Mail sin leer" accion={<button className="btn btn-sm" onClick={abrirBandeja}>Ver todos</button>}>
          <MailSinLeer mails={mails} dias={mailsPorDia} />
        </Bloque>
        <Bloque titulo="Tareas">
          <Tareas tareas={tareas} total={tareasTotal} proyectos={proyectos} quietas={quietas} />
        </Bloque>
      </Bloques>

      <Pie titulo="Resumen diario" resumen={resumenDiarioLinea({ soportado: PUSH_SOPORTADO, suscripcion, reglas })}>
        <ResumenDiario ownerId={ownerId} alCambiar={cargarConfiguracion} />
      </Pie>
    </div>
  )
}
