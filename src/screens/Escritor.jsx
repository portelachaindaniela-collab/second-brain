import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import { supabase } from '../supabase.js'
import { VACIO, claveEscrito, cuerpoEscrito, leerContenido, leerLocales, combinarEscritos, serializarGuardados } from '../escritos.mjs'
import { CabeceraPantalla } from '../estructura.jsx'
import { armarTandas } from '../correccion.mjs'
import { armarLibro, alFinal, correr, mismoTitulo, textoDe } from '../libro.mjs'
import { Correcciones, correccionesDe, parrafosDe, proponer, aplicar, descartar, mostrar } from './correcciones.js'
import { Indice, Propuesta } from './EscritorLibro.jsx'
import './Escritor.css'

// Trae las letras y el armador de PDF: se carga recién al abrir el libro.
const LibroImprenta = lazy(() => import('./LibroImprenta.jsx'))

const guardarRemoto = serializarGuardados(async registro => {
  const { pendiente: _pendiente, ...datos } = registro
  const { error } = await supabase.from('docs').upsert(datos, { onConflict: 'id' })
  if (error) throw error
})

async function pedirIA(body) {
  const { data, error } = await supabase.functions.invoke('escritor-ia', { body })
  if (!error) return data
  let respuesta = null
  try { respuesta = await error.context.json() } catch { /* queda el mensaje general */ }
  throw Object.assign(new Error(respuesta?.error || 'No me pude conectar. Revisá internet y probá de nuevo.'), respuesta)
}

const TIPOS = { txt: 'text/plain;charset=utf-8', html: 'text/html;charset=utf-8', pdf: 'application/pdf' }
function bajar(nombre, contenido, tipo) {
  const limpio = nombre.replace(/[<>:"/\\|?*]/g,'_').split('').map(c => c.charCodeAt(0) < 32 ? '_' : c).join('')
  const url = URL.createObjectURL(new Blob([contenido], { type: TIPOS[tipo] }))
  const a = document.createElement('a'); a.href = url; a.download = `${limpio}.${tipo}`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Revisar: manda el texto por partes, subraya lo que corregiría y deja elegir. Nada cambia sin aceptarlo.
function Corrector({ editor }) {
  const [avance, setAvance] = useState(null)
  const [aviso, setAviso] = useState('')
  const parar = useRef(false)
  const revisados = useRef(new Set())
  const lista = useEditorState({ editor, selector: ({ editor: e }) => e ? correccionesDe(e) : [] }) || []
  useEffect(() => { parar.current = false; return () => { parar.current = true } }, [])

  async function revisar() {
    parar.current = false; setAviso('')
    const parrafos = parrafosDe(editor)
    const tandas = armarTandas(parrafos).map(t => t.filter(x => !revisados.current.has(x.texto))).filter(t => t.length)
    try {
      for (let i = 0; i < tandas.length; i++) {
        setAvance({ parte: i + 1, total: tandas.length })
        let r
        while (!r) {
          try { r = await pedirIA({ accion: 'corregir', parrafos: tandas[i].map(x => x.texto) }) }
          catch (e) {
            if (e.limite !== 'minuto') throw e
            // La IA gratis acepta pocos pedidos por minuto: se espera y se sigue sola.
            setAvance({ parte: i + 1, total: tandas.length, espera: true })
            const hasta = Date.now() + (e.esperar_s ?? 30) * 1000
            while (Date.now() < hasta && !parar.current) await new Promise(listo => setTimeout(listo, 300))
          }
          if (parar.current || editor.isDestroyed) return
        }
        tandas[i].forEach((trozo, j) => { proponer(editor, trozo, r.parrafos[j]); revisados.current.add(trozo.texto) })
      }
      if (!correccionesDe(editor).length) setAviso(parrafos.some(p => p.texto.trim()) ? 'No encontré nada para corregir.' : 'Todavía no hay texto para revisar.')
    } catch (e) { if (!parar.current) setAviso(e.message) }
    finally { setAvance(null) }
  }
  const dejar = cambios => descartar(editor, cambios.map(c => c.id))

  return <div className="corrector">
    <div className="corrector-linea">
      <button className="btn btn-primary" disabled={!editor || !!avance} onClick={revisar}>{avance ? 'Revisando…' : 'Corregir texto'}</button>
      {avance && <><span role="status">{avance.espera ? 'La IA gratis pide esperar un momento. Sigo sola.' : avance.total > 1 ? `Parte ${avance.parte} de ${avance.total}` : 'Leyendo tu texto'}</span><button className="btn btn-sm" onClick={() => { parar.current = true }}>Parar</button></>}
      {!avance && <span role="status">{aviso || (lista.length ? `${lista.length} ${lista.length === 1 ? 'corrección' : 'correcciones'}` : 'Puntuación, tildes, mayúsculas y ortografía. Si seleccionás una parte, reviso solo esa.')}</span>}
      {lista.length > 1 && <span className="corrector-todas"><button className="btn btn-sm" onClick={() => aplicar(editor, lista.map(c => c.id))}>Corregir todas</button><button className="btn btn-sm" onClick={() => dejar(lista)}>Dejar como está</button></span>}
    </div>
    {lista.length > 0 && <ul>{lista.map(c => <li key={c.id}>
      <button className="corrector-cambio" title="Ver en el texto" onClick={() => mostrar(editor, c)}><del>{c.antes}</del><ins>{c.despues}</ins></button>
      <button className="btn btn-sm btn-primary" onClick={() => aplicar(editor, [c.id])}>Corregir</button><button className="btn btn-sm" onClick={() => dejar([c])}>Dejar</button>
    </li>)}</ul>}
  </div>
}

const ESTADOS_GUARDADO = new Set(['Guardado', 'Guardado en tu cuenta'])

function Documento({ inicial, cambiar, borrar, capitulos, capituloId, ubicar }) {
  const actual = useRef(inicial)
  const [titulo, setTitulo] = useState(inicial.title)
  const [estado, setEstado] = useState(inicial.pendiente ? 'Borrador en este dispositivo' : 'Guardado')
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [fuente, setFuente] = useState('serif')
  const [tamano, setTamano] = useState(18)
  const [enfoque, setEnfoque] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const montado = useRef(true)
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: false }), TextAlign.configure({ types: ['heading','paragraph'] }), Correcciones],
    content: leerContenido(inicial.body) || VACIO,
    editorProps: { attributes: { role:'textbox', 'aria-label':'Contenido del documento', 'aria-multiline':'true', spellcheck:'true', lang:'es' } },
    onUpdate: ({ editor: instancia }) => modificar({ body: cuerpoEscrito(instancia.getJSON()) })
  })
  const formato = useEditorState({ editor, selector: ({ editor: instancia }) => instancia ? {
    negrita: instancia.isActive('bold'), cursiva: instancia.isActive('italic'), subrayado: instancia.isActive('underline'),
    lista: instancia.isActive('bulletList'), numerada: instancia.isActive('orderedList'),
    palabras: instancia.getText().trim() ? instancia.getText().trim().split(/\s+/u).length : 0,
    caracteres: instancia.getText().length
  } : {} })

  function modificar(cambios) {
    const doc = { ...actual.current, ...cambios, updated_at: new Date().toISOString(), pendiente: true }
    actual.current = doc
    try { localStorage.setItem(claveEscrito(doc.owner_id, doc.id), JSON.stringify(doc)); setEstado('Borrador guardado en este dispositivo'); setError('') }
    catch { setError('No se pudo guardar la copia local. Usá Guardar o descargá una copia antes de cerrar.'); setEstado('Cambios sin guardar') }
    cambiar(doc); setVersion(v => v + 1)
  }

  const guardar = useCallback(async () => {
    const doc = { ...actual.current, title: actual.current.title.trim() || 'Sin título' }
    if (!doc.pendiente) return
    if (montado.current) setEstado('Guardando…')
    try {
      await guardarRemoto(doc)
      if (actual.current.updated_at === doc.updated_at && actual.current.body === doc.body && (actual.current.title.trim() || 'Sin título') === doc.title) {
        actual.current = { ...doc, pendiente: false }
        try {
          const clave = claveEscrito(doc.owner_id, doc.id)
          const local = JSON.parse(localStorage.getItem(clave) || 'null')
          if (!local || (local.updated_at === doc.updated_at && local.body === doc.body && (local.title.trim() || 'Sin título') === doc.title)) localStorage.setItem(clave, JSON.stringify(actual.current))
        } catch { /* La copia en la cuenta ya está confirmada. */ }
        if (montado.current) { setEstado('Guardado en tu cuenta'); setError(''); cambiar(actual.current) }
      }
    } catch {
      if (montado.current) { setEstado('Pendiente de guardar en tu cuenta'); setError('No se pudo guardar en tu cuenta. Conservamos el borrador local si el almacenamiento está disponible. Podés reintentar con Guardar.') }
    }
  }, [cambiar])

  useEffect(() => { const timer = setTimeout(guardar, 1000); return () => clearTimeout(timer) }, [version, guardar])
  useEffect(() => {
    montado.current = true
    const alCerrar = e => { if (actual.current.pendiente) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', alCerrar)
    return () => { montado.current = false; window.removeEventListener('beforeunload', alCerrar); guardar() }
  }, [guardar])

  function descargar(tipo) {
    if (!editor) return
    const escapar = texto => texto.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c])
    const contenido = tipo === 'txt' ? editor.getText() : `<!doctype html><html lang="es"><meta charset="utf-8"><title>${escapar(titulo)}</title><style>body{max-width:760px;margin:48px auto;padding:0 24px;font:18px/1.7 Georgia,serif}</style><h1>${escapar(titulo)}</h1>${editor.getHTML()}</html>`
    bajar(titulo.trim() || 'Sin título', contenido, tipo)
  }
  function boton(nombre, texto, accion, activo = false) { return <button type="button" title={nombre} aria-label={nombre} aria-pressed={activo} disabled={!editor} onMouseDown={e => e.preventDefault()} onClick={accion}>{texto}</button> }
  const guardando = estado === 'Guardando…'
  const textoGuardar = guardando ? 'Guardando…' : ESTADOS_GUARDADO.has(estado) ? 'Guardado' : 'Guardar'

  return <section className={`escritor-documento${enfoque ? ' escritor-enfoque' : ''}`}>
    <div className="escritor-documento-cabecera"><input aria-label="Título del documento" maxLength={250} value={titulo} placeholder="Sin título" onChange={e => { setTitulo(e.target.value); modificar({title:e.target.value}) }} /><button className="btn btn-sm" disabled={guardando} onClick={guardar}>{textoGuardar}</button><button className="btn btn-sm" aria-pressed={enfoque} onClick={() => setEnfoque(!enfoque)}>{enfoque ? 'Salir de enfoque' : 'Enfoque'}</button><button className="btn btn-sm btn-danger" onClick={() => setConfirmando(true)}>Eliminar</button></div>
    {confirmando && (
      <div className="confirm-box">
        ¿Eliminar "{titulo.trim() || 'Sin título'}"? No se puede deshacer.
        <div className="actions">
          <button type="button" className="btn btn-sm btn-danger" onClick={() => borrar(inicial.id)}>Sí, eliminar</button>
          <button type="button" className="btn btn-sm" onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      </div>
    )}
    {capitulos && <label className="escritor-capitulo">Capítulo <select value={capituloId ?? ''} onChange={e => ubicar(inicial.id, e.target.value)}><option value="">Suelto</option>{capitulos.map((c, i) => <option key={c.id} value={c.id}>{i + 1}. {c.titulo}</option>)}<option value="nuevo">+ Nuevo capítulo</option></select></label>}
    <div className="escritor-barra" role="toolbar" aria-label="Formato del texto">
      {boton('Deshacer','↶',() => editor.chain().focus().undo().run())}{boton('Rehacer','↷',() => editor.chain().focus().redo().run())}
      <select aria-label="Estilo de párrafo" value={editor?.isActive('heading',{level:1}) ? '1' : editor?.isActive('heading',{level:2}) ? '2' : '0'} onChange={e => Number(e.target.value) ? editor.chain().focus().setHeading({level:Number(e.target.value)}).run() : editor.chain().focus().setParagraph().run()}><option value="0">Texto normal</option><option value="1">Título</option><option value="2">Subtítulo</option></select>
      {boton('Negrita','N',() => editor.chain().focus().toggleBold().run(),formato?.negrita)}{boton('Cursiva','C',() => editor.chain().focus().toggleItalic().run(),formato?.cursiva)}{boton('Subrayado','S',() => editor.chain().focus().toggleUnderline().run(),formato?.subrayado)}
      {boton('Lista con viñetas','• Lista',() => editor.chain().focus().toggleBulletList().run(),formato?.lista)}{boton('Lista numerada','1. Lista',() => editor.chain().focus().toggleOrderedList().run(),formato?.numerada)}
      {boton('Alinear a la izquierda','Izq.',() => editor.chain().focus().setTextAlign('left').run())}{boton('Centrar','Centro',() => editor.chain().focus().setTextAlign('center').run())}{boton('Alinear a la derecha','Der.',() => editor.chain().focus().setTextAlign('right').run())}
      <select aria-label="Fuente para escribir" value={fuente} onChange={e => setFuente(e.target.value)}><option value="serif">Serif</option><option value="sans-serif">Sans serif</option><option value="monospace">Monoespaciada</option></select>
      <select aria-label="Tamaño para escribir" value={tamano} onChange={e => setTamano(Number(e.target.value))}>{[16,18,20,24].map(n => <option key={n} value={n}>{n} px</option>)}</select>
    </div>
    {error && <p className="feedback-error" role="alert">{error}</p>}
    <Corrector editor={editor} />
    <div className="escritor-papel" style={{'--escritor-fuente':fuente, '--escritor-tamano':`${tamano}px`}} onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); guardar() } }}><EditorContent editor={editor} /></div>
    <footer className="escritor-estado"><span role="status">{estado}</span><span>{formato?.palabras || 0} palabras · {formato?.caracteres || 0} caracteres</span><button className="btn btn-sm" onClick={() => descargar('txt')}>Descargar TXT</button><button className="btn btn-sm" onClick={() => descargar('html')}>Descargar con formato</button></footer>
  </section>
}

export default function Escritor({ ownerId }) {
  const [docs, setDocs] = useState([])
  const [seleccion, setSeleccion] = useState(null)
  const [busqueda, setBusqueda] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [capitulos, setCapitulos] = useState([])
  const [lugares, setLugares] = useState({})
  const [libroListo, setLibroListo] = useState(false)
  const [editando, setEditando] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [propuesta, setPropuesta] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [ordenando, setOrdenando] = useState(false)
  const cambiar = useCallback(doc => setDocs(prev => [doc, ...prev.filter(d => d.id !== doc.id)]), [])
  useEffect(() => {
    let vivo = true
    async function cargar() {
      let locales = []
      try { locales = leerLocales(localStorage, ownerId) } catch { if (vivo) setError('No se pudo leer el almacenamiento local.') }
      if (vivo) { setDocs(locales); setSeleccion(locales[0]?.id || null) }
      try {
        const remotos = []
        for (let pagina = 0; ; pagina += 500) {
          const { data, error } = await supabase.from('docs').select('id,owner_id,project_id,title,body,updated_at').eq('owner_id',ownerId).is('project_id',null).order('id').range(pagina,pagina+499)
          if (error) throw error
          remotos.push(...data); if (data.length < 500) break
        }
        if (!vivo) return
        const todos = combinarEscritos(remotos, locales)
        setDocs(todos); setSeleccion(todos[0]?.id || null)
      } catch { if (vivo) setError('No se pudieron cargar los textos de tu cuenta. Podés trabajar con tus borradores locales.') }
      finally { if (vivo) setCargando(false) }
    }
    cargar(); return () => { vivo = false }
  }, [ownerId])
  const cargarLibro = useCallback(async () => {
    const [caps, lugs] = await Promise.all([
      supabase.from('libro_capitulos').select('id,titulo,orden,created_at'),
      supabase.from('libro_lugares').select('doc_id,capitulo_id,orden'),
    ])
    if (caps.error || lugs.error) { setError('No se pudieron cargar los capítulos. Tus textos están igual que siempre.'); return }
    setCapitulos(caps.data); setLugares(Object.fromEntries(lugs.data.map(l => [l.doc_id, l]))); setLibroListo(true)
  }, [])
  useEffect(() => { cargarLibro() }, [cargarLibro])

  const libro = armarLibro(docs, capitulos, lugares)

  // Un cambio en el libro. Si falla, se avisa y se vuelve a leer cómo quedó.
  async function enLibro(tarea) {
    setOcupado(true); setError('')
    try { await tarea() } catch { setError('No se pudo guardar ese cambio en el libro. Probá de nuevo.'); await cargarLibro() }
    finally { setOcupado(false) }
  }
  const sinError = ({ data, error: e }) => { if (e) throw e; return data }

  async function agregarCapitulo(titulo, orden) {
    const c = sinError(await supabase.from('libro_capitulos').insert({ owner_id: ownerId, titulo, orden }).select('id,titulo,orden,created_at').single())
    setCapitulos(prev => [...prev, c])
    return c
  }
  async function guardarLugares(filas) {
    sinError(await supabase.from('libro_lugares').upsert(filas.map(f => ({ ...f, owner_id: ownerId })), { onConflict: 'doc_id' }))
    setLugares(prev => ({ ...prev, ...Object.fromEntries(filas.map(f => [f.doc_id, f])) }))
  }
  const ultimoLugar = capituloId => alFinal(Object.values(lugares).filter(l => l.capitulo_id === capituloId))
  // El escrito tiene que estar en la cuenta antes de ponerlo en un capítulo.
  async function asegurar(doc) { if (doc?.pendiente) await guardarRemoto({ ...doc, title: doc.title.trim() || 'Sin título' }) }

  const ubicar = (docId, valor) => enLibro(async () => {
    if (!valor) {
      sinError(await supabase.from('libro_lugares').delete().eq('doc_id', docId))
      setLugares(({ [docId]: _fuera, ...resto }) => resto)
      return
    }
    await asegurar(docs.find(d => d.id === docId))
    const c = valor === 'nuevo' ? await agregarCapitulo('Capítulo nuevo', alFinal(capitulos)) : { id: valor }
    await guardarLugares([{ doc_id: docId, capitulo_id: c.id, orden: ultimoLugar(c.id) }])
    if (valor === 'nuevo') setEditando(true)
  })
  const acciones = {
    crearCapitulo: () => enLibro(async () => { await agregarCapitulo('Capítulo nuevo', alFinal(capitulos)); setEditando(true) }),
    renombrar: (id, titulo) => enLibro(async () => {
      sinError(await supabase.from('libro_capitulos').update({ titulo }).eq('id', id))
      setCapitulos(prev => prev.map(c => c.id === id ? { ...c, titulo } : c))
    }),
    borrarCapitulo: id => enLibro(async () => {
      sinError(await supabase.from('libro_capitulos').delete().eq('id', id))
      setCapitulos(prev => prev.filter(c => c.id !== id))
    }),
    moverCapitulo: (id, hacia) => {
      const nueva = correr(libro.capitulos, id, hacia)
      if (nueva) enLibro(async () => {
        sinError(await supabase.from('libro_capitulos').upsert(nueva.map((c, i) => ({ id: c.id, owner_id: ownerId, titulo: c.titulo, orden: i + 1 }))))
        setCapitulos(prev => prev.map(c => ({ ...c, orden: nueva.findIndex(n => n.id === c.id) + 1 })))
      })
    },
    moverEscrito: (capitulo, id, hacia) => {
      const nueva = correr(capitulo.docs, id, hacia)
      if (nueva) enLibro(() => guardarLugares(nueva.map((d, i) => ({ doc_id: d.id, capitulo_id: capitulo.id, orden: i + 1 }))))
    },
    nuevoEscrito: capituloId => { const doc = nuevo(); enLibro(async () => { await asegurar(doc); await guardarLugares([{ doc_id: doc.id, capitulo_id: capituloId, orden: ultimoLugar(capituloId) }]) }) },
  }

  async function ordenarPorTema() {
    setOrdenando(true); setError('')
    try {
      const textos = libro.sueltos.slice(0, 20)
      const r = await pedirIA({ accion: 'ordenar', capitulos: libro.capitulos.map(c => c.titulo), textos: textos.map(d => ({ id: d.id, titulo: d.title, comienzo: textoDe(leerContenido(d.body)).slice(0, 600) })) })
      if (!r.capitulos.length) setError('No me di cuenta del tema de esos textos. Podés ponerlos a mano: abrí uno y elegí el capítulo.')
      else setPropuesta(textos.map(d => ({ id: d.id, title: d.title, titulo: r.capitulos.find(c => c.ids.includes(d.id))?.titulo ?? '' })))
    } catch (e) { setError(e.message) }
    finally { setOrdenando(false) }
  }
  const aceptarPropuesta = () => enLibro(async () => {
    const conocidos = [...libro.capitulos], filas = []
    for (const f of propuesta.filter(x => x.titulo)) {
      let c = conocidos.find(x => mismoTitulo(x.titulo, f.titulo))
      if (!c) { c = await agregarCapitulo(f.titulo, alFinal(conocidos)); conocidos.push(c) }
      await asegurar(docs.find(d => d.id === f.id))
      filas.push({ doc_id: f.id, capitulo_id: c.id, orden: ultimoLugar(c.id) + filas.filter(x => x.capitulo_id === c.id).length })
    }
    await guardarLugares(filas)
    setPropuesta(null)
  })
  const abrir = id => { setSeleccion(id); setLeyendo(false); setPropuesta(null) }

  function nuevo() {
    const doc = { id:crypto.randomUUID(), owner_id:ownerId, project_id:null, title:'Sin título', body:cuerpoEscrito(VACIO), updated_at:new Date().toISOString(), pendiente:true }
    try { localStorage.setItem(claveEscrito(ownerId,doc.id),JSON.stringify(doc)) } catch { setError('El almacenamiento local no está disponible. Recordá guardar en tu cuenta o descargar una copia.') }
    cambiar(doc); abrir(doc.id)
    return doc
  }
  async function borrar(id) {
    try { localStorage.removeItem(claveEscrito(ownerId, id)) } catch { /* la copia local puede quedar huérfana, no bloquea el borrado */ }
    const { error } = await supabase.from('docs').delete().eq('id', id)
    if (error) { setError('No se pudo eliminar: ' + error.message); return }
    const resto = docs.filter(d => d.id !== id)
    setDocs(resto)
    if (seleccion === id) setSeleccion(resto[0]?.id || null)
  }
  const actual = docs.find(d => d.id === seleccion)
  const conTextos = libro.capitulos.some(c => c.docs.length)
  const titulosPropuestos = propuesta ? [...new Set([...libro.capitulos.map(c => c.titulo), ...propuesta.map(f => f.titulo)])].filter(Boolean) : []
  return <div className="escritor"><CabeceraPantalla titulo="Escribir" subtitulo="Tus textos se juntan por tema y van formando los capítulos de tu libro."
    accion={<>{conTextos && <button className="btn" onClick={() => setLeyendo(!leyendo)}>{leyendo ? 'Seguir escribiendo' : 'Ver el libro armado'}</button>}<button className="btn btn-primary" disabled={cargando} onClick={() => nuevo()}>+ Nuevo texto</button></>} />
    {error && <p className="feedback-error" role="alert">{error}</p>}
    <div className="escritor-layout">
      <Indice libro={libro} listo={libroListo && !cargando} seleccion={leyendo || propuesta ? null : seleccion} abrir={abrir} busqueda={busqueda} setBusqueda={setBusqueda} editando={editando} setEditando={setEditando} acciones={acciones} ordenar={ordenarPorTema} ordenando={ordenando} />
      {cargando ? <p className="empty-state">Abriendo tus textos…</p>
        : propuesta ? <Propuesta filas={propuesta} titulos={titulosPropuestos} ocupado={ocupado} aceptar={aceptarPropuesta} cancelar={() => setPropuesta(null)} cambiar={(id, titulo) => setPropuesta(prev => prev.map(f => f.id === id ? { ...f, titulo } : f))} />
        : leyendo && conTextos ? <Suspense fallback={<p className="empty-state">Armando las hojas del libro…</p>}><LibroImprenta ownerId={ownerId} capitulos={libro.capitulos} sueltos={libro.sueltos.length} bajar={bajar} /></Suspense>
        : actual ? <Documento key={actual.id} inicial={actual} cambiar={cambiar} borrar={borrar} capitulos={libroListo ? libro.capitulos : null} capituloId={libro.capitulos.find(c => c.docs.some(d => d.id === actual.id))?.id} ubicar={ubicar} />
        : <div className="card card-pad escritor-vacio"><h2>La página está en blanco.</h2><p>Una idea, un relato, algo que quieras guardar. Empezá por donde quieras.</p><button className="btn" onClick={() => nuevo()}>Escribir mi primer texto</button></div>}
    </div></div>
}
