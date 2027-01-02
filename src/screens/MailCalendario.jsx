import { useEffect, useRef, useState } from 'react'
import Agenda from './Agenda.jsx'
import { importarEventosComunidad, textoImportacion } from '../comunidadImportar.js'
import Bandeja from './Bandeja.jsx'
import { supabase, hora } from '../supabase.js'
import { unirRepetidos } from '../eventosUnicos.mjs'
import { EVENTOS_COMUNIDAD } from '../comunidadEventos.mjs'
import { Bloque, Pie } from '../estructura.jsx'
import { proximosEventos, cuandoFalta } from '../calendarioMes.mjs'

const hora24 = iso => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

const dondeCuando = e => [new Date(e.all_day ? e.starts_at.slice(0, 10) + 'T12:00' : e.starts_at).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric' }).replace(/^./, l => l.toUpperCase()), e.all_day ? 'todo el día' : `a las ${hora24(e.starts_at)}`].join(', ')

// Lo que viene: para no tener que acordarse de mirar el calendario.
function LoProximo({ eventos }) {
  return eventos.map((e, i) => <div key={e.id} className="lo-proximo">
    <small>{i === 0 ? `Lo próximo, ${cuandoFalta(e)}` : i === 1 ? 'Después' : 'Y después'}</small>
    <strong>{e.title || '(sin título)'}</strong>
    <span>{dondeCuando(e)}{e.location ? ` · ${e.location}` : ''}</span>
  </div>)
}

export default function MailCalendario({ tab, revision, proyectos, google, conectarGoogle, abrirMail, sincronizar, sincronizando, errorSync }) {
  const [filtros, setFiltros] = useState({ busqueda: '', sinLeer: false })
  const [extra, setExtra] = useState(0)
  const [cifras, setCifras] = useState({ sinLeer: null, proximos: [] })
  const [importando, setImportando] = useState(false)
  const [importacion, setImportacion] = useState(null)
  const bloqueCalendario = useRef(null)
  const bloqueMail = useRef(null)

  useEffect(() => {
    let vivo = true
    const ayer = new Date(Date.now() - 86400000)
    Promise.all([
      supabase.from('emails').select('id', { count: 'exact', head: true }).eq('is_unread', true),
      supabase.from('calendar_events').select('id,title,starts_at,ends_at,all_day,location').gte('starts_at', ayer.toISOString()).order('starts_at').limit(30),
    ]).then(([mails, siguientes]) => {
      if (vivo) setCifras({ sinLeer: mails.count ?? 0, proximos: proximosEventos(unirRepetidos(siguientes.data || [])) })
    })
    return () => { vivo = false }
  }, [revision, extra])

  // "Ver calendario" / "Ver todos los mails" desde Hoy: el mail está debajo del mes, se lleva al pedido.
  // Al abrir la pantalla no se mueve: la cabecera va primero.
  const tabAnterior = useRef(tab)
  useEffect(() => {
    if (tabAnterior.current === tab) return
    tabAnterior.current = tab
    const destino = tab === 'mail' ? bloqueMail.current : bloqueCalendario.current
    destino?.scrollIntoView({ block: 'start' })
  }, [tab])

  async function importar() {
    setImportando(true); setImportacion(null)
    try {
      const r = await importarEventosComunidad()
      setImportacion(r)
      if (r.creados) setExtra(x => x + 1)
    } catch (e) { setImportacion({ error: e.message || 'No se pudo importar los eventos de Comunidad.' }) }
    finally { setImportando(false) }
  }

  const sinLeer = cifras.sinLeer
  const proximo = cifras.proximos[0]
  const frase = sinLeer == null ? '' : proximo ? `Lo próximo, ${cuandoFalta(proximo)}: ${proximo.title || '(sin título)'}.` : 'Mar en calma: no tenés nada agendado por delante.'
  const pieGoogle = google?.conectado
    ? { resumen: `conectado como ${google.cuenta}${google.sincronizado_at ? ` · sincronizado ${hora(google.sincronizado_at)}` : ''}`, boton: sincronizando ? 'Sincronizando…' : 'Sincronizar ahora', onBoton: sincronizar }
    : google
      ? { resumen: google.reconectar ? 'pide volver a conectar la cuenta' : 'sin conectar', boton: google.reconectar ? 'Reconectar Google' : 'Conectar Google', onBoton: conectarGoogle }
      : { resumen: 'consultando…', boton: null }

  return (
    <div>
      <div ref={bloqueCalendario}>
        <Agenda enBloque revision={revision + extra} proyectos={proyectos} frase={frase} proximos={<LoProximo eventos={cifras.proximos} />} debajo={<div ref={bloqueMail}>
          <Bloque titulo="Botellas al mar" accion={sinLeer != null && <span className="bloque-nota">{sinLeer ? `${sinLeer} sin leer` : 'todo leído'}</span>}>
            <div className="action-row mail-filtros">
              <input aria-label="Buscar mails por asunto" placeholder="Buscar mails por asunto" value={filtros.busqueda} onChange={e => setFiltros(f => ({ ...f, busqueda: e.target.value }))} />
              <label className="check-label"><input type="checkbox" checked={filtros.sinLeer} onChange={e => setFiltros(f => ({ ...f, sinLeer: e.target.checked }))} />Solo sin leer</label>
            </div>
            <Bandeja enBloque filtros={filtros} revision={revision} abrirMail={abrirMail} />
          </Bloque>
        </div>} />
      </div>

      <Pie titulo="Google" resumen={pieGoogle.resumen} boton={pieGoogle.boton} onBoton={pieGoogle.onBoton} ocupado={sincronizando} nota={errorSync} />
      <Pie titulo="Comunidad" resumen={`${EVENTOS_COMUNIDAD.length} eventos de tu web para sumar al calendario`}
        boton={importando ? 'Importando…' : 'Importar'} onBoton={importar} ocupado={importando} nota={textoImportacion(importacion)} />
    </div>
  )
}
