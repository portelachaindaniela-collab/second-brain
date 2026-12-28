// Quién es quién en la Oficina: lo que no está en la base (con qué trabaja cada agente de PDG).
// Lo usan la pantalla Oficina (src/oficina.mjs) y la Edge Function oficina-chat, así los dos dicen lo mismo.
// Los trabajadores no están acá: su nombre y su descripción salen de la tabla `trabajadores`.

export const EQUIPOS = {
  trabajadores: { nombre: 'Trabajadores', descripcion: 'Corren solos en el servidor, cada uno con su horario.' },
  pdg: { nombre: 'PDG comercial', descripcion: 'Preparan la venta de Point Data Global, cuenta por cuenta.' },
}

// Los agentes comerciales de PDG: el nombre y el rol salen de pdg_agentes; acá, con qué trabaja cada uno
// (lo que lee supabase/functions/pdg-agente).
const HERRAMIENTAS_PDG = ['Manual comercial de PDG', 'Ficha de la cuenta', 'Trabajos aprobados de la cuenta', 'IA']
export function herramientasPdg(clave) {
  if (clave === 'femina') return ['Webs de tus cuentas (las mira todos los días)', 'Búsqueda web con IA', 'Su criterio en el Manual de PDG', 'IA']
  return clave === 'prospector' || clave === 'demo' ? [...HERRAMIENTAS_PDG, 'Lee la web de la cuenta'] : HERRAMIENTAS_PDG
}

// Quiénes son mujeres (el resto habla en masculino). Lo usan los prompts de oficina-chat, los informes de las
// reuniones y el dibujo de cada personaje.
export const MUJERES = new Set([
  'trabajadores:maria', 'trabajadores:tareas_estancadas', 'trabajadores:google_sync', 'trabajadores:agenda_valentina', 'trabajadores:opera',
  'pdg:marketing', 'pdg:femina', 'admin:agenda_dulce', 'admin:limpieza', 'sistemas:mesa_entrada',
])
export function generoDe(id) { return MUJERES.has(id) ? 'f' : 'm' }

// Supervisores: quién se encarga de que lo acordado en una reunión se cumpla en cada área (PDG, por ahora, María).
export const SUPERVISORES = { trabajadores: 'trabajadores:maria', pdg: 'trabajadores:maria', sistemas: 'sistemas:mesa_entrada', admin: 'trabajadores:maria' }
export const AREAS_TAREA = Object.keys(SUPERVISORES)

// Id de un agente en la Oficina: "<equipo>:<clave>".
export function idAgente(equipo, clave) { return `${equipo}:${clave}` }
export function partirId(id) {
  const m = /^(trabajadores|pdg):([a-z0-9_-]{1,40})$/.exec(String(id ?? ''))
  return m ? { equipo: m[1], clave: m[2] } : null
}

// Las marcas de lugar y hora de la charla guardada («[en el pasillo, 15/11/26, 1:54 p. m.]»): son solo para que el agente
// sepa dónde fue cada cosa. Si la IA las copia en lo que contesta, se sacan antes de guardar y de mostrar.
const MARCA = /\[(?:en |salieron |fuera )[^\]\n]{0,80}?\d{1,2}\/\d{1,2}\/\d{2,4}[^\]\n]{0,40}\]\s*/giu
export const limpiarMarcas = t => String(t ?? '').replace(MARCA, '').trim()
