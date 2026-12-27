// Pantalla Campañas: lo que el Investigador de campañas encontró y cómo se lleva una al calendario.

export const TEMA_SEMANA = 'Campañas que me gustaron'

// Al llevar una campaña al calendario: lo que hicieron entra a la Ficha con su fuente (los agentes solo usan hechos
// de la Ficha) y la idea queda como día del calendario.
export function paraCalendario(c, fecha, redes = ['linkedin', 'x']) {
  return {
    dato: { grupo: 'Campañas', dato: `${c.marca}, campaña «${c.campana}»: ${c.que_hicieron}`, fuente: c.fuente_titulo ? `${c.fuente_titulo} · ${c.fuente_url}` : c.fuente_url },
    dia: { fecha, tema_semana: TEMA_SEMANA, tema_dia: c.idea, redes, formato_instagram: redes.includes('instagram') ? 'carrusel' : 'ninguno' },
  }
}

// Mañana en Buenos Aires: el día que se propone por defecto.
export function manana(ahora = new Date()) {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)
  const d = new Date(`${hoy}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function separar(campanas) {
  return {
    nuevas: campanas.filter(c => c.estado === 'nueva'),
    usadas: campanas.filter(c => c.estado === 'usada'),
  }
}
