// Clientes de UP: estados, orden y links para contactar (sin React, con tests).

export const ESTADOS = [
  { id: 'nuevo', label: 'Por contactar', uno: 'Por contactar' },
  { id: 'contactado', label: 'Contactados', uno: 'Contactado' },
  { id: 'respondio', label: 'Respondieron', uno: 'Respondió' },
  { id: 'cliente', label: 'Clientes', uno: 'Cliente' },
  { id: 'descartado', label: 'Descartados', uno: 'Descartado' },
]

export const NOMBRE_RED = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X', youtube: 'YouTube', whatsapp: 'WhatsApp' }

// Los de un estado, la mejor oportunidad primero; con filtro de búsqueda (rubro o ciudad).
export function filtrarClientes(lista, estado, busqueda = '') {
  const [rubro, ciudad] = busqueda ? busqueda.split('|') : []
  return lista
    .filter(c => c.estado === estado && (!rubro || (c.rubro === rubro && c.ciudad === ciudad)))
    .sort((a, b) => b.puntaje - a.puntaje || a.nombre.localeCompare(b.nombre))
}

export function contarPorEstado(lista) {
  return Object.fromEntries(ESTADOS.map(e => [e.id, lista.filter(c => c.estado === e.id).length]))
}

// Las búsquedas hechas, para filtrar: "gimnasios · Rosario".
export function busquedas(lista) {
  const vistas = new Map()
  for (const c of lista) vistas.set(`${c.rubro}|${c.ciudad}`, `${c.rubro} · ${c.ciudad}`)
  return [...vistas].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label))
}

// Abre el correo de Daniela con el mail listo. No manda nada solo.
export function linkMail(c) {
  if (!c.emails?.length) return null
  const q = [c.asunto && `subject=${encodeURIComponent(c.asunto)}`, c.mensaje && `body=${encodeURIComponent(c.mensaje)}`].filter(Boolean).join('&')
  return `mailto:${c.emails[0]}${q ? `?${q}` : ''}`
}

// WhatsApp con el mensaje: el de su web o, si no, el teléfono de Maps (Argentina por defecto).
export function linkWhatsapp(c) {
  let numero = c.redes?.whatsapp?.match(/(?:wa\.me\/|phone=)(\d{8,15})/)?.[1]
  if (!numero && c.telefono) {
    const d = c.telefono.replace(/\D/g, '')
    if (c.telefono.trim().startsWith('+')) numero = d
    else if (d.length >= 10) numero = `549${d.replace(/^0/, '').replace(/^(\d{2,4})15/, '$1')}`
  }
  if (!numero) return null
  return `https://wa.me/${numero}${c.mensaje ? `?text=${encodeURIComponent(c.mensaje)}` : ''}`
}

// Columnas de la planilla: todo lo que informa Google Maps más lo que encontré en su web.
export const COLUMNAS_PLANILLA = [
  ['Negocio', c => c.nombre], ['Categoría', c => c.categoria], ['Rubro buscado', c => c.rubro], ['Ciudad', c => c.ciudad],
  ['Dirección', c => c.direccion], ['Teléfono', c => c.telefono], ['Mail', c => (c.emails || []).join(', ')], ['Web', c => c.web],
  ...Object.entries(NOMBRE_RED).map(([red, nombre]) => [nombre, c => c.redes?.[red]]),
  ['Nota en Google', c => (c.nota != null ? String(c.nota).replace('.', ',') : '')], ['Reseñas', c => c.resenas], ['Precio', c => c.precio],
  ['Situación', c => c.situacion], ['Horarios', c => (c.horarios || []).join(' | ')], ['Lo que le falta', c => (c.faltas || []).map(f => f.texto).join(' | ')],
  ['Estado', c => ESTADOS.find(e => e.id === c.estado)?.uno], ['Google Maps', c => c.maps_url],
]

// Planilla CSV que abren Excel y Google Sheets (separada por punto y coma, con BOM para los acentos).
export function aCsv(lista) {
  const celda = v => {
    const t = String(v ?? '').replace(/\r?\n/g, ' ')
    return /[;"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const filas = [COLUMNAS_PLANILLA.map(([t]) => t), ...lista.map(c => COLUMNAS_PLANILLA.map(([, f]) => f(c)))]
  return '﻿' + filas.map(f => f.map(celda).join(';')).join('\r\n')
}
