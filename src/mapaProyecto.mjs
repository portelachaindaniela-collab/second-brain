// Qué tareas se ven como carpas en la isla de un proyecto. Sin red ni React.

// Hasta cuatro: las últimas hechas y después las que faltan, para que se vea de dónde se viene y qué sigue.
export function paradasDelProyecto(tareas, max = 4) {
  const porFecha = (a, b) => (a.touched_at ?? '').localeCompare(b.touched_at ?? '')
  const hechas = tareas.filter(t => t.done).sort(porFecha), faltan = tareas.filter(t => !t.done).sort(porFecha)
  const lugarHechas = Math.max(Math.min(2, hechas.length), max - faltan.length)
  return [...hechas.slice(-lugarHechas), ...faltan].slice(0, max)
}

export const diasQuieta = (tarea, ahora = Date.now()) => tarea.touched_at ? Math.floor((ahora - Date.parse(tarea.touched_at)) / 86_400_000) : 0
