import { useState } from 'react'
import { generateHTML } from '@tiptap/react'
import { htmlDelLibro } from '../libro.mjs'
import { leerContenido, VACIO } from '../escritos.mjs'

const mostrarFecha = valor => new Date(valor).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
const TITULO = 'Mi libro'

function Escrito({ doc, seleccion, abrir, mover }) {
  return <div className="indice-escrito">
    <button className={doc.id === seleccion ? 'seleccionado' : ''} onClick={() => abrir(doc.id)} aria-current={doc.id === seleccion ? 'true' : undefined}>
      <strong>{doc.title || 'Sin título'}</strong><small>{mostrarFecha(doc.updated_at)}{doc.pendiente ? ' · Borrador' : ''}</small>
    </button>
    {mover && <Flechas nombre={doc.title || 'Sin título'} mover={mover} />}
  </div>
}

function Flechas({ nombre, mover }) {
  return <span className="indice-flechas">
    <button aria-label={`Subir ${nombre}`} onClick={() => mover(-1)}>↑</button>
    <button aria-label={`Bajar ${nombre}`} onClick={() => mover(1)}>↓</button>
  </span>
}

function EditarCapitulo({ capitulo, renombrar, mover, borrar }) {
  const [titulo, setTitulo] = useState(capitulo.titulo)
  const [confirmando, setConfirmando] = useState(false)
  const guardar = () => { const t = titulo.trim(); if (!t) setTitulo(capitulo.titulo); else if (t !== capitulo.titulo) renombrar(t) }
  return <div className="indice-editar">
    <input aria-label="Nombre del capítulo" maxLength={120} value={titulo} onChange={e => setTitulo(e.target.value)} onBlur={guardar} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    <Flechas nombre={`el capítulo ${capitulo.titulo}`} mover={mover} />
    {confirmando
      ? <p>¿Borrar el capítulo? Sus textos no se borran: quedan sueltos. <button className="btn btn-sm btn-danger" onClick={borrar}>Sí, borrar</button> <button className="btn btn-sm" onClick={() => setConfirmando(false)}>Cancelar</button></p>
      : <button className="indice-borrar" onClick={() => setConfirmando(true)}>Borrar capítulo</button>}
  </div>
}

// El índice: los capítulos con sus escritos apilados y, abajo, los que todavía no tienen capítulo.
export function Indice({ libro, listo, seleccion, abrir, busqueda, setBusqueda, editando, setEditando, acciones, ordenar, ordenando }) {
  const coincide = d => d.title.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase())
  const sueltos = libro.sueltos.filter(coincide)
  return <aside className="escritor-indice">
    <div className="indice-cabecera"><h2>{TITULO}</h2>{listo && libro.capitulos.length > 0 && <button className="btn btn-sm" aria-pressed={editando} onClick={() => setEditando(!editando)}>{editando ? 'Listo' : 'Editar'}</button>}</div>
    <input type="search" aria-label="Buscar por título" placeholder="Buscar por título…" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
    {libro.capitulos.map((c, i) => {
      const docs = c.docs.filter(coincide)
      if (busqueda && !docs.length) return null
      return <section key={c.id} className={`indice-capitulo lomo-${i % 6}`}>
        <header><small>Capítulo {i + 1}</small>{!editando && <h3>{c.titulo}</h3>}</header>
        {editando && <EditarCapitulo key={c.titulo} capitulo={c} renombrar={t => acciones.renombrar(c.id, t)} mover={h => acciones.moverCapitulo(c.id, h)} borrar={() => acciones.borrarCapitulo(c.id)} />}
        {docs.map(d => <Escrito key={d.id} doc={d} seleccion={seleccion} abrir={abrir} mover={editando && !busqueda ? h => acciones.moverEscrito(c, d.id, h) : null} />)}
        {!docs.length && <p className="indice-vacio">Todavía no tiene textos.</p>}
        {!editando && !busqueda && <button className="indice-sumar" onClick={() => acciones.nuevoEscrito(c.id)}>+ Escribir en este capítulo</button>}
      </section>
    })}
    {listo && !busqueda && <button className="btn" onClick={() => acciones.crearCapitulo()}>+ Nuevo capítulo</button>}
    {sueltos.length > 0 && <section className="indice-sueltos">
      <header><h3>{listo ? 'Textos sueltos' : 'Mis textos'}</h3>{listo && !busqueda && <button className="btn btn-sm btn-primary" disabled={ordenando} onClick={ordenar}>{ordenando ? 'Leyendo tus textos…' : 'Ordenar por tema'}</button>}</header>
      {listo && !busqueda && <p className="indice-vacio">La IA lee el título y el comienzo de cada uno y te propone los capítulos. Vos decidís.</p>}
      {sueltos.map(d => <Escrito key={d.id} doc={d} seleccion={seleccion} abrir={abrir} />)}
    </section>}
  </aside>
}

// Lo que propone la IA, para aceptarlo como está o cambiarlo antes.
export function Propuesta({ filas, titulos, cambiar, aceptar, cancelar, ocupado }) {
  return <section className="escritor-documento escritor-propuesta">
    <h2>Así quedarían los capítulos</h2>
    <p>Si alguno no va ahí, cambialo. Nada se mueve hasta que aceptes.</p>
    {filas.map(f => <label key={f.id}><span>{f.title || 'Sin título'}</span>
      <select value={f.titulo} onChange={e => cambiar(f.id, e.target.value)}><option value="">Dejar suelto</option>{titulos.map(t => <option key={t} value={t}>{t}</option>)}</select>
    </label>)}
    <div className="action-row"><button className="btn btn-primary" disabled={ocupado || !filas.some(f => f.titulo)} onClick={aceptar}>{ocupado ? 'Armando…' : 'Aceptar'}</button><button className="btn" disabled={ocupado} onClick={cancelar}>Cancelar</button></div>
  </section>
}

// El libro de corrido: tapa, índice y capítulos. El contenido sale del editor (generateHTML escapa el texto).
export function Lectura({ capitulos, extensiones, descargar }) {
  const aHtml = d => generateHTML(leerContenido(d.body) ?? VACIO, extensiones)
  const conTextos = capitulos.filter(c => c.docs.length)
  const ir = id => document.getElementById(`leer-${id}`)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return <article className="libro">
    <header className="libro-tapa">
      <h2>{TITULO}</h2>
      <ol>{conTextos.map(c => <li key={c.id}><button onClick={() => ir(c.id)}>{c.titulo}</button></li>)}</ol>
      <button className="btn" onClick={() => descargar(TITULO, htmlDelLibro(TITULO, conTextos, aHtml))}>Descargar el libro</button>
    </header>
    {conTextos.map((c, i) => <section key={c.id} id={`leer-${c.id}`} className={`libro-capitulo lomo-${i % 6}`}>
      <p>Capítulo {i + 1}</p><h2>{c.titulo}</h2>
      {c.docs.map(d => <div key={d.id} className="libro-escrito"><h3>{d.title || 'Sin título'}</h3><div className="tiptap" dangerouslySetInnerHTML={{ __html: aHtml(d) }} /></div>)}
    </section>)}
  </article>
}
