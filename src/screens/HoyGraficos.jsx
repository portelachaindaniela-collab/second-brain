import { topRemitentes, tareasPorProyecto } from '../hoyGraficos.mjs'
import { Barra } from './Panorama.jsx'
import './HoyGraficos.css'

const n = v => Number(v ?? 0).toLocaleString('es-AR')

// Columnas de los próximos días; hoy resaltado.
export function ProximosDias({ dias, resaltar = 0 }) {
  const max = Math.max(1, ...dias.map(d => d.n))
  return <div className="hoy-columnas" role="img" aria-label={dias.map(d => `${d.etiqueta} ${d.dia}: ${d.n}`).join(', ')}>
    {dias.map((d, i) => <div key={d.inicio} className={i === (resaltar < 0 ? dias.length + resaltar : resaltar) ? 'hoy-col hoy-col-hoy' : 'hoy-col'}>
      <span className="hoy-col-num">{d.n || ''}</span>
      <div className="hoy-col-barra"><div style={{ height: `${(d.n / max) * 100}%` }} /></div>
      <span className="hoy-col-dia">{d.etiqueta}<br />{d.dia}</span>
    </div>)}
  </div>
}

export function Sitios({ sitios, enOrden }) {
  if (!sitios.length) return <p className="pano-vacio">María todavía no revisó los sitios</p>
  const max = Math.max(100, ...sitios.map(s => s.latencia ?? 0))
  return <>
    {sitios.map(s => <div key={s.nombre} className="pano-fila" title={s.url}>
      <span className="pano-quien"><i style={{ background: s.nivel === 'ok' ? 'var(--green-600)' : s.nivel === 'error' ? 'var(--red-600)' : 'var(--amber-600)' }} />{s.nombre.replace(/\s*\(.*\)$/, '')}</span>
      <Barra valor={s.latencia ?? 0} maximo={max} color={s.nivel === 'ok' ? 'var(--green-600)' : 'var(--red-600)'} />
      <span className="pano-num">{s.latencia != null ? `${s.latencia} ms` : s.nivel}</span>
    </div>)}
    {enOrden.length > 0 && <p className="pano-sistema">en orden: {enOrden.join(' · ')}</p>}
  </>
}

export function MailSinLeer({ mails, dias }) {
  const remitentes = topRemitentes(mails, 4)
  const max = Math.max(1, ...remitentes.map(r => r[1]))
  return <>
    <ProximosDias dias={dias} resaltar={-1} />
    {remitentes.length > 0 && <p className="hoy-subtitulo">quién escribe más</p>}
    {remitentes.map(([quien, v]) => <div key={quien} className="pano-fila pano-fila-baja">
      <span className="pano-quien">{quien}</span>
      <Barra valor={v} maximo={max} color="var(--id-azul)" />
      <span className="pano-num">{v}</span>
    </div>)}
  </>
}

export function Tareas({ tareas, total, proyectos, quietas }) {
  const grupos = tareasPorProyecto(tareas, proyectos)
  const max = Math.max(1, ...grupos.map(g => g.n))
  return <>
    <div className="pano-trio hoy-trio">
      <div><small>abiertas</small><b>{n(total)}</b></div>
      <div><small>quietas +3 días</small><b className={quietas ? 'txt-corriendo' : undefined}>{n(quietas)}</b></div>
      <div><small>proyectos</small><b>{grupos.filter(g => g.id).length}</b></div>
    </div>
    {grupos.map(g => <div key={g.id ?? 'sin'} className="pano-fila pano-fila-baja">
      <span className="pano-quien"><i style={{ background: g.color }} />{g.nombre}</span>
      <Barra valor={g.n} maximo={max} color={g.color} />
      <span className="pano-num">{g.n}</span>
    </div>)}
    {total === 0 && <p className="pano-vacio">no hay tareas abiertas</p>}
  </>
}
