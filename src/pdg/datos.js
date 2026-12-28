import { supabase } from '../supabase.js'
import { leerAgenteMd, EQUIPO_MARKETING } from './comercial.mjs'
import manualMd from '../../sales-system-pdg/00_context_pdg.md?raw'
import a1 from '../../sales-system-pdg/agent_01_prospector.md?raw'
import a2 from '../../sales-system-pdg/agent_02_demo_prep.md?raw'
import a3 from '../../sales-system-pdg/agent_03_battlecards.md?raw'
import a4 from '../../sales-system-pdg/agent_04_proposal_builder.md?raw'
import a5 from '../../sales-system-pdg/agent_05_marketing.md?raw'
import a6 from '../../sales-system-pdg/agent_06_femina.md?raw'

export const AGENTES_POR_DEFECTO = [
  leerAgenteMd('prospector', a1, 1), leerAgenteMd('demo', a2, 2), leerAgenteMd('objeciones', a3, 3),
  leerAgenteMd('propuesta', a4, 4), leerAgenteMd('marketing', a5, 5), leerAgenteMd('femina', a6, 6),
  ...EQUIPO_MARKETING.map(({ clave, nombre, rol, instrucciones, orden }) => ({ clave, nombre, rol, instrucciones, orden })),
]
export const MANUAL_POR_DEFECTO = manualMd.trim()

// La primera vez que se abre, carga el manual y los agentes de sales-system-pdg. Después manda lo editado en la app.
export async function asegurarSemilla() {
  const [m, a] = await Promise.all([
    supabase.from('pdg_manual').select('owner_id').maybeSingle(),
    supabase.from('pdg_agentes').select('clave'),
  ])
  if (m.error) throw m.error
  if (a.error) throw a.error
  if (!m.data) {
    const { error } = await supabase.from('pdg_manual').insert({ texto: MANUAL_POR_DEFECTO })
    if (error) throw error
  }
  const tiene = new Set((a.data || []).map(x => x.clave))
  const faltan = AGENTES_POR_DEFECTO.filter(x => !tiene.has(x.clave))
  if (faltan.length) {
    const { error } = await supabase.from('pdg_agentes').insert(faltan)
    if (error) throw error
  }
}

export async function correrAgente(agente, cuenta_id, pedido) {
  const { data, error } = await supabase.functions.invoke('pdg-agente', { body: { agente, cuenta_id, pedido } })
  let r = data
  if (error?.context) { try { r = await error.context.json() } catch { /* queda el error genérico */ } }
  if (error || r?.error) throw new Error(r?.error || 'El agente no pudo trabajar.')
  return r
}
