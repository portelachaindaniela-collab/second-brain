import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { leerContenido } from '../escritos.mjs'
import { componer, componerTapa, DATOS_VACIOS, FORMATOS, lomoCalculado } from '../imprenta.mjs'
import { prepararImprenta, pdfInterior, pdfTapa, familiaDe, PANTALLA } from '../imprentaPdf.js'

const CAMPOS = Object.keys(DATOS_VACIOS).join(',')

// Una hoja dibujada con las mismas posiciones que lleva el PDF.
function Hoja({ hoja, ancho, alto, nombre, recorte }) {
  return <svg className="imprenta-hoja" viewBox={recorte ?? `0 0 ${ancho} ${alto}`} role="img" aria-label={nombre}>
    {hoja.items.map((i, k) => i.t === 'rect' ? <rect key={k} x={i.x} y={i.y} width={i.ancho} height={i.alto} fill={PANTALLA[i.color]} />
      : i.t === 'circulo' ? <circle key={k} cx={i.x} cy={i.y} r={i.r} fill={PANTALLA[i.color]} />
        : <text key={k} x={i.x} y={i.y} fontSize={i.tam} fill={PANTALLA[i.color]} style={{ fontFamily: familiaDe(i.fuente) }} transform={i.giro ? `rotate(90 ${i.x} ${i.y})` : undefined}>{i.texto}</text>)}
  </svg>
}

function DatosDelLibro({ datos, cambiar, guardar, estado, lomo }) {
  const campo = (k, rotulo, x = {}) => {
    const props = { value: datos[k] ?? '', onChange: e => cambiar({ [k]: e.target.value }), onBlur: guardar, ...x }
    return <label className="field"><span>{rotulo}</span>{x.rows ? <textarea {...props} /> : <input {...props} />}</label>
  }
  return <div className="imprenta-datos">
    {campo('titulo', 'Título', { maxLength: 200, placeholder: 'Mi libro' })}
    {campo('autoria', 'Nombre de autor o autora', { maxLength: 200 })}
    {campo('subtitulo', 'Subtítulo (si lleva)', { maxLength: 300 })}
    <label className="field"><span>Tamaño de la hoja</span><select value={datos.formato} onChange={e => cambiar({ formato: e.target.value })} onBlur={guardar}>{FORMATOS.map(f => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select></label>
    {campo('dedicatoria', 'Dedicatoria (si lleva)', { maxLength: 2000, rows: 2 })}
    {campo('contratapa', 'Texto de la contratapa', { maxLength: 1200, rows: 2 })}
    {campo('isbn', 'ISBN (si lo tramitaste)', { maxLength: 40 })}
    {campo('lomo_mm', 'Ancho del lomo en mm (si la imprenta te da otro)', { type: 'number', min: 1, max: 100, step: 0.1, placeholder: String(lomo).replace('.', ',') })}
    <p role="status">{estado}</p>
  </div>
}

function useAngosto() {
  const [angosto, setAngosto] = useState(() => window.matchMedia('(max-width: 700px)').matches)
  useEffect(() => {
    const consulta = window.matchMedia('(max-width: 700px)'), cambio = e => setAngosto(e.matches)
    consulta.addEventListener('change', cambio)
    return () => consulta.removeEventListener('change', cambio)
  }, [])
  return angosto
}

// El libro terminado: se hojea en pantalla y se baja en dos PDF, el interior y la tapa, como los pide una imprenta.
export default function LibroImprenta({ ownerId, capitulos, sueltos, bajar }) {
  const [imprenta, setImprenta] = useState(null)
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [estado, setEstado] = useState('')
  const [bajando, setBajando] = useState('')
  const [lugar, setLugar] = useState(0) // 0 es la tapa; después, el número de hoja
  const angosto = useAngosto()
  const actual = useRef(null), guardado = useRef('')

  useEffect(() => {
    let vivo = true
    prepararImprenta().then(i => { if (vivo) setImprenta(i) }).catch(() => { if (vivo) setError('No se pudo armar el libro. Revisá internet y probá de nuevo.') })
    supabase.from('libro_datos').select(CAMPOS).maybeSingle().then(({ data, error: e }) => {
      if (!vivo) return
      if (e) { setError('No se pudieron leer los datos del libro. Probá de nuevo.'); return }
      actual.current = { ...DATOS_VACIOS, ...data }; guardado.current = JSON.stringify(actual.current); setDatos(actual.current)
    })
    return () => { vivo = false }
  }, [])

  const cambiar = x => { actual.current = { ...actual.current, ...x }; setDatos(actual.current); setEstado('') }
  const guardar = useCallback(async () => {
    const d = actual.current, texto = JSON.stringify(d)
    if (!d || texto === guardado.current) return
    const { error: e } = await supabase.from('libro_datos').upsert({ ...d, lomo_mm: Number(d.lomo_mm) > 0 ? Math.min(100, Number(d.lomo_mm)) : null, owner_id: ownerId, updated_at: new Date().toISOString() })
    if (e) { setEstado('No se pudo guardar. Probá de nuevo.'); return }
    guardado.current = texto; setEstado('Guardado')
  }, [ownerId])
  useEffect(() => () => { guardar() }, [guardar])

  const deferidos = useDeferredValue(datos)
  const libro = useMemo(() => {
    if (!imprenta || !deferidos) return null
    const faltan = new Set()
    // Lo que la letra del libro no tiene (emojis, por ejemplo) saldría como un cuadrado: se saca y se avisa.
    const limpiar = t => [...t.normalize('NFC')].filter(c => {
      if (/\s/.test(c) || imprenta.conocidas.has(c.codePointAt(0))) return true
      if (!/[\u200b-\u200f\ufe0e\ufe0f\u{1f3fb}-\u{1f3ff}]/u.test(c)) faltan.add(c)
      return false
    }).join('')
    const interior = componer({
      datos: deferidos, medir: imprenta.medir, cortar: imprenta.cortar, limpiar, anio: new Date().getFullYear(),
      capitulos: capitulos.filter(c => c.docs.length).map(c => ({ titulo: c.titulo, docs: c.docs.map(d => ({ titulo: d.title === 'Sin título' ? '' : d.title, contenido: leerContenido(d.body) })) })),
    })
    return { interior, tapa: componerTapa({ datos: deferidos, paginas: interior.hojas.length, medir: imprenta.medir, limpiar }), faltan: [...faltan] }
  }, [imprenta, deferidos, capitulos])

  if (error) return <p className="feedback-error" role="alert">{error}</p>
  if (!libro) return <p className="empty-state">Armando las hojas del libro…</p>

  const { interior, tapa, faltan } = libro
  const total = interior.hojas.length
  // En pantalla grande, el libro abierto: la par a la izquierda y la impar a la derecha.
  const desde = angosto ? lugar : lugar <= 1 ? lugar : lugar - lugar % 2
  const visibles = angosto || desde === 1 ? [desde] : [desde, desde + 1].filter(n => n <= total)
  const mover = n => {
    if (angosto) return setLugar(Math.min(total, Math.max(0, lugar + n)))
    setLugar(n > 0 ? Math.min(total, desde === 0 ? 1 : desde === 1 ? 2 : desde + 2) : desde <= 1 ? 0 : desde === 2 ? 1 : desde - 2)
  }
  const titulo = datos.titulo.trim() || 'Mi libro'

  async function descargar(cual) {
    setBajando(cual); setEstado('')
    try {
      await guardar()
      if (cual === 'interior') bajar(`${titulo} - interior`, await pdfInterior(imprenta, interior, datos), 'pdf')
      else bajar(`${titulo} - tapa`, await pdfTapa(imprenta, tapa, datos), 'pdf')
    } catch { setError('No se pudo armar el PDF. Recargá la página y probá de nuevo.') }
    finally { setBajando('') }
  }

  return <section className="escritor-documento imprenta">
    <header className="imprenta-cabecera">
      <div><h2>{titulo}</h2><p>{total} páginas. Así como lo ves sale impreso.</p></div>
      <div className="imprenta-bajar">
        <button className="btn btn-primary" disabled={!!bajando} onClick={() => descargar('interior')}>{bajando === 'interior' ? 'Armando…' : 'Descargar el interior (PDF)'}</button>
        <button className="btn btn-primary" disabled={!!bajando} onClick={() => descargar('tapa')}>{bajando === 'tapa' ? 'Armando…' : 'Descargar la tapa (PDF)'}</button>
      </div>
    </header>
    {(!datos.titulo.trim() || !datos.autoria.trim()) && <p className="imprenta-aviso">Antes de mandarlo, completá {[!datos.titulo.trim() && 'el título', !datos.autoria.trim() && 'tu nombre'].filter(Boolean).join(' y ')} en «Datos del libro».</p>}
    {sueltos > 0 && <p className="imprenta-aviso">{sueltos === 1 ? 'Queda 1 texto suelto que no entra' : `Quedan ${sueltos} textos sueltos que no entran`} en el libro hasta que {sueltos === 1 ? 'lo pongas' : 'los pongas'} en un capítulo.</p>}
    {faltan.length > 0 && <p className="imprenta-aviso">Estos símbolos no se pueden imprimir y los saqué del libro: {faltan.slice(0, 20).join(' ')}</p>}
    <details className="imprenta-detalle"><summary>Datos del libro</summary><DatosDelLibro datos={datos} cambiar={cambiar} guardar={guardar} estado={estado} lomo={lomoCalculado(total)} /></details>

    <div className="imprenta-pasar">
      <button className="btn" disabled={lugar === 0} onClick={() => mover(-1)} aria-label="Hojas anteriores">←</button>
      <label>Ir a <select value={lugar === 0 ? 'tapa' : [...interior.indice].reverse().find(c => c.pagina <= visibles.at(-1))?.pagina ?? 1} onChange={e => setLugar(e.target.value === 'tapa' ? 0 : Number(e.target.value))}>
        <option value="tapa">Tapa y contratapa</option><option value={1}>Primeras hojas</option>
        {interior.indice.map((c, i) => <option key={c.pagina} value={c.pagina}>{i + 1}. {c.titulo}</option>)}
      </select></label>
      <span role="status">{lugar === 0 ? 'Tapa' : visibles.length > 1 ? `Páginas ${visibles[0]} y ${visibles[1]}` : `Página ${visibles[0]}`}</span>
      <button className="btn" disabled={visibles.at(-1) >= total} onClick={() => mover(1)} aria-label="Hojas siguientes">→</button>
    </div>
    {lugar === 0
      ? <div className="imprenta-tapa"><Hoja hoja={tapa} nombre="Contratapa, lomo y tapa" recorte={`${tapa.sangrado} ${tapa.sangrado} ${tapa.ancho - 2 * tapa.sangrado} ${tapa.alto - 2 * tapa.sangrado}`} /></div>
      : <div className={`imprenta-abierto${!angosto && desde === 1 ? ' sola-derecha' : ''}`}>{visibles.map(n => <Hoja key={n} hoja={interior.hojas[n - 1]} ancho={interior.ancho} alto={interior.alto} nombre={`Página ${n}`} />)}</div>}
  </section>
}
