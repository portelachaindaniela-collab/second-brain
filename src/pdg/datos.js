import { supabase } from '../supabase.js'
import { leerAgenteMd } from './comercial.mjs'
import manualMd from '../../sales-system-pdg/00_context_pdg.md?raw'
import a6 from '../../sales-system-pdg/agent_06_femina.md?raw'

export const AGENTES_POR_DEFECTO = [leerAgenteMd('femina', a6, 6)]
export const MANUAL_POR_DEFECTO = manualMd.trim()

// La primera vez que se abre, carga el manual y el criterio de Femina de sales-system-pdg. Después manda lo editado en la app.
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
