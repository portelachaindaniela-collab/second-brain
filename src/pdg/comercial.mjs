// Cálculos del departamento comercial de PDG (sin React, con tests).
export { NOMBRE_SEGMENTO } from '../../supabase/functions/pdg-femina/logic.mjs'
export const NOMBRE_ETAPA = { prospecto: 'Prospecto', contactada: 'Contactada', demo: 'Demo', propuesta: 'Propuesta', negociacion: 'Negociación', ganada: 'Ganada', perdida: 'Perdida' }

export const ETAPAS = ['prospecto', 'contactada', 'demo', 'propuesta', 'negociacion', 'ganada', 'perdida']
export const ETAPAS_ABIERTAS = ['prospecto', 'contactada', 'demo', 'propuesta', 'negociacion']
export const SEGMENTOS = ['club', 'liga', 'agencia', 'medio', 'marca', 'otro']

export function hoyISO(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

// Cuentas abiertas con próxima acción, la más urgente primero; las vencidas marcadas. Sin fecha van al final.
export function proximasAcciones(cuentas, hoy = hoyISO()) {
  return cuentas
    .filter(c => ETAPAS_ABIERTAS.includes(c.etapa) && (c.proxima_accion || c.proxima_fecha))
    .map(c => ({ ...c, vencida: !!c.proxima_fecha && c.proxima_fecha < hoy, esHoy: c.proxima_fecha === hoy }))
    .sort((a, b) => (a.proxima_fecha || '9999').localeCompare(b.proxima_fecha || '9999') || a.nombre.localeCompare(b.nombre))
}

export function cifras(cuentas, hoy = hoyISO()) {
  const abiertas = cuentas.filter(c => ETAPAS_ABIERTAS.includes(c.etapa))
  return {
    abiertas: abiertas.length,
    enDemo: cuentas.filter(c => c.etapa === 'demo').length,
    enPropuesta: cuentas.filter(c => c.etapa === 'propuesta' || c.etapa === 'negociacion').length,
    ganadas: cuentas.filter(c => c.etapa === 'ganada').length,
    vencidas: abiertas.filter(c => c.proxima_fecha && c.proxima_fecha < hoy).length,
    sinAccion: abiertas.filter(c => !c.proxima_accion && !c.proxima_fecha).length,
  }
}

export function porSegmento(cuentas) {
  return SEGMENTOS.map(s => ({ segmento: s, total: cuentas.filter(c => c.segmento === s && ETAPAS_ABIERTAS.includes(c.etapa)).length })).filter(x => x.total > 0)
}

// Manual y criterio de Femina a partir de los .md de sales-system-pdg (se cargan la primera vez).
export function leerAgenteMd(clave, md, orden) {
  const titulo = md.match(/^#\s+(.+)$/m)?.[1] ?? clave
  const nombre = titulo.replace(/^Agente\s+\d+\s*:\s*/i, '').trim()
  const rol = md.match(/^##\s+Rol\s*\n([\s\S]*?)(?=^##\s)/m)?.[1]?.trim() ?? ''
  const i = md.search(/^##\s+(?!Rol\b)/m)
  const instrucciones = i >= 0 ? md.slice(i).trim() : ''
  return { clave, nombre, rol, instrucciones, orden }
}
