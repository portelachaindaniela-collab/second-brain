// Correo de Second Brain (sin React, con tests): agrupa los correos en hilos y arma la lista de a quién escribir.
// Un correo: { id, de, para, asunto, cuerpo, hilo_id, mision_id, leido, creado }. de / para: 'daniela' o un agente.
import { AGENTES_UP } from '../supabase/functions/_shared/oficina.mjs'

export const DANIELA = 'daniela'
export const MARIA = 'trabajadores:maria'
export const FILTROS = [['recibidos', 'Recibidos'], ['enviados', 'Enviados'], ['misiones', 'Misiones de María']]

export const nombreDe = (id, nombres = {}) => id === DANIELA ? 'Vos' : nombres[id] ?? String(id ?? '').split(':').pop()
export const raizDe = c => c.hilo_id ?? c.id

// Hilos: el más reciente primero; dentro de cada uno, los correos en orden.
export function hilos(correos = []) {
  const porRaiz = new Map()
  for (const c of correos) {
    const r = raizDe(c)
    if (!porRaiz.has(r)) porRaiz.set(r, [])
    porRaiz.get(r).push(c)
  }
  return [...porRaiz.entries()].map(([raiz, lista]) => {
    const mensajes = [...lista].sort((a, b) => String(a.creado).localeCompare(String(b.creado)) || a.id - b.id)
    const ultimo = mensajes.at(-1)
    const primero = mensajes.find(m => m.id === raiz) ?? mensajes[0]
    const otro = mensajes.map(m => (m.de === DANIELA ? m.para : m.de)).find(x => x && x !== DANIELA) ?? DANIELA
    return {
      raiz, asunto: primero.asunto, mensajes, ultimo, conQuien: otro,
      mision_id: mensajes.find(m => m.mision_id)?.mision_id ?? null,
      sinLeer: mensajes.filter(m => m.para === DANIELA && !m.leido).length,
      recibido: mensajes.some(m => m.para === DANIELA), enviado: mensajes.some(m => m.de === DANIELA),
    }
  }).sort((a, b) => String(b.ultimo.creado).localeCompare(String(a.ultimo.creado)))
}

export function filtrar(lista, filtro, texto = '') {
  const q = texto.trim().toLowerCase()
  return lista.filter(h => (filtro === 'enviados' ? h.enviado : filtro === 'misiones' ? h.mision_id : h.recibido)
    && (!q || h.mensajes.some(m => `${m.asunto} ${m.cuerpo}`.toLowerCase().includes(q))))
}

export const sinLeer = (correos = []) => correos.filter(c => c.para === DANIELA && !c.leido).length

// A quién se puede escribir: María primero, después cada equipo (los que conversan en la Oficina).
export function destinatarios({ trabajadores = [], pdg = [] } = {}) {
  const lista = [
    ...trabajadores.map(t => ({ id: `trabajadores:${t.clave}`, nombre: t.nombre, equipo: 'Trabajadores' })),
    ...Object.entries(AGENTES_UP).map(([clave, a]) => ({ id: `up:${clave}`, nombre: a.nombre, equipo: 'UP' })),
    ...pdg.map(a => ({ id: `pdg:${a.clave}`, nombre: a.nombre, equipo: (a.orden ?? 0) >= 100 ? 'Marketing de PDG' : 'PDG comercial' })),
  ]
  const maria = lista.find(x => x.id === MARIA)
  return maria ? [maria, ...lista.filter(x => x !== maria)] : lista
}

// "hace 5 min", "ayer 14:30", "3 dic"
export function cuando(iso, ahora = Date.now()) {
  const t = new Date(iso).getTime()
  const min = Math.round((ahora - t) / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const opciones = { timeZone: 'America/Argentina/Buenos_Aires' }
  const dia = d => new Intl.DateTimeFormat('en-CA', { ...opciones, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  const hora = new Intl.DateTimeFormat('es-AR', { ...opciones, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t)
  if (dia(t) === dia(ahora)) return hora
  if (dia(t) === dia(ahora - 86400000)) return `ayer ${hora}`
  return new Intl.DateTimeFormat('es-AR', { ...opciones, day: 'numeric', month: 'short' }).format(t)
}
