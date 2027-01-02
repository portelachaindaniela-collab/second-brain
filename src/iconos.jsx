// Íconos de línea del menú, uno por pantalla.
const TRAZOS = {
  hoy: 'M12 3.500v2M12 18.500v2M3.5 12h2M18.5 12h2M6 6l1.4 1.400M16.6 16.600L18 18M6 18l1.4-1.400M16.6 7.400L18 6M12 8.500a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  flujo: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z',
  mailcal: 'M4 6h16v12H4zM4 7l8 6 8-6',
  escribir: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  postulaciones: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  eventos: 'M5 6h14v13H5zM5 10h14M9 4v4M15 4v4',
  metricas: 'M5 19V11M10 19V5M15 19v-6M20 19V8',
  cursos: 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5',
  aprendizaje: 'M9 18h6M10 21h4M8 14a5 5 0 118 0c-1 1-1 2-1 2H9s0-1-1-2z',
  proyecto: 'M4 7h6l2 2h8v10H4z',
  trabajadores: 'M6 9h12v9H6zM12 9V5M9 13h.01M15 13h.01M4 12v3M20 12v3',
  mas: 'M5 7h14M5 12h14M5 17h14',
}

export function Icono({ nombre }) {
  return <svg className="icono" viewBox="0 0 24 24" aria-hidden="true"><path d={TRAZOS[nombre]} /></svg>
}
