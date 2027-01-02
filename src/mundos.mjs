// El menú de BS67 y el ambiente de cada pantalla. Los colores de cada ambiente están en mundos.css.
export const MENU = [
  { id: 'hoy', nombre: 'Hoy', mundo: 'mar' },
  { id: 'flujo', nombre: 'Flujo', mundo: 'mural' },
  { id: 'mailcal', nombre: 'Mail y Calendario', corto: 'Agenda', mundo: 'mar' },
  { id: 'escribir', nombre: 'Escribir', mundo: 'mural' },
  { id: 'postulaciones', nombre: 'Postulaciones', mundo: 'maquinas' },
  { id: 'eventos', nombre: 'Eventos', mundo: 'mar' },
  { id: 'metricas', nombre: 'Métricas', mundo: 'maquinas' },
  { id: 'cursos', nombre: 'Cursos', mundo: 'mural' },
  { id: 'aprendizaje', nombre: 'Aprendizaje', mundo: 'mural' },
  { id: 'trabajadores', nombre: 'Trabajadores', mundo: 'maquinas' },
]

// Las que no están en el menú (un proyecto, un mail, una herramienta) van con el mar, como Hoy.
export const mundoDe = pantalla => MENU.find(m => m.id === pantalla)?.mundo ?? 'mar'
