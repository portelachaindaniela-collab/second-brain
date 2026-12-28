import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { NOMBRE_RED } from './hoy.mjs'
import { MATERIAL, ESTADOS, renglones, creadas, porRed, textosDe, deHoy, hojasDe } from './ideas.mjs'

// Ideas: una hoja por proyecto, todas con la misma plantilla: el temario y el plan de acción. Las publicaciones y los textos se cuentan solos; el resto lo edita Daniela.
const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`

function Parte({ titulo, texto, ayuda = 'Un punto por renglón.', guardar, children }) {
  const [nuevo, setNuevo] = useState(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function enviar(e) {
    e.preventDefault()
    setOcupado(true)
    const error = await guardar(nuevo.trim())
    setOcupado(false)
    setAviso(error ? 'No se pudo guardar: ' + error : '')
    if (!error) setNuevo(null)
  }
  return (
    <section className="up-id-parte">
      <div className="up-id-enc">
        <h4>{titulo}</h4>
        {nuevo === null && <button className="up-hoy-mas" aria-label={`Editar «${titulo}»`} onClick={() => setNuevo(texto)}>Editar</button>}
      </div>
      {nuevo === null ? children : (
        <form onSubmit={enviar}>
          <textarea autoFocus aria-label={titulo} rows={Math.max(4, nuevo.split('\n').length + 3)} value={nuevo} onChange={e => setNuevo(e.target.value)} />
          <p className="up-hoy-gris">{ayuda}</p>
          <div className="up-hoy-acc">
            <button type="submit" className="lleno" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" disabled={ocupado} onClick={() => { setNuevo(null); setAviso('') }}>Cancelar</button>
          </div>
          {aviso && <p className="up-hoy-aviso" role="status">{aviso}</p>}
        </form>
      )}
    </section>
  )
}

function Lista({ texto, pasos }) {
  const puntos = renglones(texto)
  const Tipo = pasos ? 'ol' : 'ul'
  return puntos.length ? <Tipo className="up-id-lista">{puntos.map((p, i) => <li key={i}>{p}</li>)}</Tipo> : <p className="up-hoy-gris">Todavía no hay nada.</p>
}

// El temario: un renglón por tema y una columna por material. Se guarda solo al salir de cada casilla.
function Temario({ inicial, salidas, guardar }) {
  const [temas, setTemas] = useState(inicial)
  const [aviso, setAviso] = useState('')
  const [sacar, setSacar] = useState(null)
  const ultimo = useRef(inicial)
  const cola = useRef(Promise.resolve())
  const cambiar = (hacer, avisar = true) => {
    ultimo.current = hacer(ultimo.current)
    setTemas(ultimo.current)
    if (!avisar) return
    cola.current = cola.current.then(async () => {
      const error = await guardar({ temas: ultimo.current })
      setAviso(error ? 'No se pudo guardar: ' + error : '')
    })
  }
  const poner = (id, campo, valor, avisar) => cambiar(ts => ts.map(t => (t.id === id ? { ...t, [campo]: valor } : t)), avisar)
  return (
    <section className="up-tm">
      <div className="up-tm-caja">
        <table>
          <thead><tr><th>Tema</th><th>De qué trata</th>{MATERIAL.map(([id, n]) => <th key={id}>{n}</th>)}<th aria-label="Sacar" /></tr></thead>
          <tbody>
            {temas.map((t, i) => (
              <tr key={t.id}>
                <th scope="row"><div><i>{i + 1}</i><textarea rows={1} aria-label={`Tema ${i + 1}`} placeholder="Escribí el tema" value={t.tema ?? ''} onChange={e => poner(t.id, 'tema', e.target.value, false)} onBlur={() => cambiar(ts => ts)} /></div></th>
                <td><textarea rows={1} aria-label={`De qué trata el tema ${i + 1}`} value={t.detalle ?? ''} onChange={e => poner(t.id, 'detalle', e.target.value, false)} onBlur={() => cambiar(ts => ts)} /></td>
                {MATERIAL.map(([id, n]) => {
                  const hoy = deHoy(t.tema, id, salidas)
                  const estado = hoy ?? t[id] ?? ''
                  return (
                    <td key={id} className={`up-tm-e ${estado}`}>
                      <select aria-label={`${n}, tema ${i + 1}`} disabled={Boolean(hoy)} title={hoy ? 'Sale solo de Hoy' : undefined} value={estado} onChange={e => poner(t.id, id, e.target.value)}>
                        {ESTADOS.map(([v, e]) => <option key={v} value={v}>{v ? e : 'No se hace'}</option>)}
                      </select>
                      <span aria-hidden="true">{ESTADOS.find(([v]) => v === estado)?.[1]}</span>
                    </td>
                  )
                })}
                <td className="up-tm-x">{sacar === t.id
                  ? <><button onClick={() => { setSacar(null); cambiar(ts => ts.filter(x => x.id !== t.id)) }}>Sacar</button><button onClick={() => setSacar(null)}>No</button></>
                  : <button aria-label={`Sacar el tema ${i + 1}`} onClick={() => (t.tema || t.detalle ? setSacar(t.id) : cambiar(ts => ts.filter(x => x.id !== t.id)))}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="up-hoy-mas" onClick={() => cambiar(ts => [...ts, { id: crypto.randomUUID(), tema: '', detalle: '' }], false)}>+ Sumar tema</button>
      {aviso && <p className="up-hoy-aviso" role="status">{aviso}</p>}
    </section>
  )
}

function Nombre({ valor, boton, guardar, cancelar }) {
  const [nombre, setNombre] = useState(valor)
  const [aviso, setAviso] = useState('')
  async function enviar(e) {
    e.preventDefault()
    if (!nombre.trim()) { setAviso('Escribí el nombre del proyecto.'); return }
    const error = await guardar(nombre.trim())
    if (error) setAviso('No se pudo guardar: ' + error)
  }
  return (
    <form className="up-hoy-acc up-id-nombre" onSubmit={enviar}>
      <input autoFocus type="text" maxLength={40} aria-label="Nombre del proyecto" placeholder="Nombre del proyecto" value={nombre} onChange={e => setNombre(e.target.value)} />
      <button type="submit" className="lleno">{boton}</button>
      <button type="button" onClick={cancelar}>Cancelar</button>
      {aviso && <p className="up-hoy-aviso" role="status">{aviso}</p>}
    </form>
  )
}

function Hoja({ plan, salidas, variantes, guardar }) {
  const [renombrar, setRenombrar] = useState(false)
  const { piezas, total } = creadas(plan.piezas)
  const textos = textosDe(variantes)
  const parte = campo => ({ texto: plan[campo] ?? '', guardar: t => guardar({ [campo]: t }) })
  return (
    <article className="up-id">
      {renombrar
        ? <Nombre valor={plan.nombre} boton="Guardar" cancelar={() => setRenombrar(false)} guardar={async nombre => { const e = await guardar({ nombre }); if (!e) setRenombrar(false); return e }} />
        : <div className="up-id-tit"><h2>{plan.nombre}</h2><button className="up-hoy-mas" onClick={() => setRenombrar(true)}>Cambiar nombre</button></div>}
      <Temario inicial={plan.temas} salidas={salidas} guardar={guardar} />
      <h3>Plan de acción</h3>
      <section className="up-id-franja">
        <h4>Se hicieron estas publicaciones</h4>
        <ul className="up-id-redes">
          {porRed(salidas).map(r => (
            <li key={r.red} className={r.publicadas ? 'salio' : ''}>
              <b>{NOMBRE_RED[r.red]}</b>
              <span>{[r.publicadas > 0 && cuantas(r.publicadas, 'publicada', 'publicadas'), r.listas > 0 && cuantas(r.listas, 'lista en Hoy', 'listas en Hoy')].filter(Boolean).join(' · ') || 'Ninguna todavía'}</span>
            </li>
          ))}
        </ul>
        {textos.total > 0 && <p className="up-hoy-gris">{cuantas(textos.total, 'texto escrito', 'textos escritos')} en Piezas. {textos.esperan ? `${cuantas(textos.esperan, 'espera', 'esperan')} tu sí.` : 'Ninguno espera tu sí.'}</p>}
      </section>
      <div className="up-id-cols">
        <Parte titulo={total ? `Se crearon ${total} piezas gráficas y audiovisuales` : 'Piezas gráficas y audiovisuales'} ayuda="Un renglón por tipo, con el número adelante. Por ejemplo: 5 placas: publicadas." {...parte('piezas')}>
          {piezas.length ? <ul className="up-id-piezas">{piezas.map((p, i) => <li key={i}><b>{p.cantidad}</b><span>{p.que}{p.nota && <small>{p.nota}</small>}</span></li>)}</ul> : <p className="up-hoy-gris">Todavía no hay nada.</p>}
        </Parte>
        <Parte titulo="Cómo se hizo" {...parte('pasos')}><Lista texto={plan.pasos} pasos /></Parte>
        <Parte titulo="Lo que funcionó y queda como regla" {...parte('reglas')}><Lista texto={plan.reglas} /></Parte>
        <Parte titulo="Qué sigue" {...parte('sigue')}><Lista texto={plan.sigue} /></Parte>
      </div>
    </article>
  )
}

export default function Ideas() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [activa, setActiva] = useState(null)
  const tira = useRef(null)

  const cargar = useCallback(async () => {
    const [planes, salidas, piezas] = await Promise.all([
      supabase.from('up_ideas').select('proyecto, nombre, orden, temas, piezas, pasos, reglas, sigue'),
      supabase.from('up_salidas').select('red, titulo, proyecto, publicada_at').not('proyecto', 'is', null),
      supabase.from('up_piezas_madre').select('up_materiales(proyecto), up_variantes(estado)').eq('elegida', true),
    ])
    const e = planes.error ?? salidas.error ?? piezas.error
    if (e) { setError(e.message); return }
    setDatos({ planes: planes.data, salidas: salidas.data, piezas: piezas.data }); setError('')
  }, [])
  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { // cada hoja se abre desde arriba, con su pestaña a la vista
    tira.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    tira.current?.closest('.up')?.scrollTo(0, 0)
  }, [activa])

  if (!datos) return error ? <div className="up-error">No se pudieron cargar las ideas: {error}</div> : <div className="up-vacio">Cargando…</div>
  const hojas = hojasDe(datos.planes)
  const receta = datos.planes.find(p => p.proyecto === 'receta')?.pasos ?? ''
  const cual = activa ?? hojas[0]?.proyecto ?? 'nueva'
  const hoja = hojas.find(h => h.proyecto === cual)
  const guardarEn = proyecto => async cambio => {
    const { error: e } = await supabase.from('up_ideas').upsert({ proyecto, ...cambio }, { onConflict: 'owner_id,proyecto' })
    if (e) return e.message
    await cargar()
  }
  async function crear(nombre) {
    const proyecto = crypto.randomUUID()
    const e = await guardarEn(proyecto)({ nombre, orden: Math.max(0, ...hojas.map(h => h.orden)) + 1 })
    if (!e) setActiva(proyecto)
    return e
  }
  const pestana = (id, nombre, detalle) => (
    <button key={id} className={'up-hoja' + (id === cual ? ' on' : '')} aria-current={id === cual ? 'page' : undefined} onClick={() => setActiva(id)}><b>{nombre}</b><small>{detalle}</small></button>
  )
  return (
    <div className="up-hoy up-id-hojas">
      {error && <div className="up-error">No se pudo actualizar: {error}</div>}
      {hoja && <Hoja key={cual} plan={hoja} guardar={guardarEn(cual)}
        salidas={datos.salidas.filter(s => s.proyecto === cual)}
        variantes={datos.piezas.filter(x => x.up_materiales?.proyecto === cual).flatMap(x => x.up_variantes)} />}
      {cual === 'receta' && (
        <article className="up-id">
          <h2>La receta para el próximo</h2>
          <Parte titulo="Los pasos para repetir" texto={receta} guardar={t => guardarEn('receta')({ pasos: t })}><Lista texto={receta} pasos /></Parte>
        </article>
      )}
      {cual === 'nueva' && (
        <article className="up-id">
          <h2>Hoja nueva</h2>
          <p className="up-hoy-gris">Ponele el nombre del proyecto. Se abre con la misma plantilla que las otras, vacía.</p>
          <Nombre valor="" boton="Crear la hoja" guardar={crear} cancelar={() => setActiva(null)} />
        </article>
      )}
      <nav className="up-hojas" aria-label="Hojas de proyectos">
        <div className="up-hojas-tira" ref={tira}>
          {hojas.map(h => pestana(h.proyecto, h.nombre, h.temas.length ? cuantas(h.temas.length, 'tema', 'temas') : 'Sin temas todavía'))}
          {pestana('receta', 'La receta', 'Para el próximo proyecto')}
        </div>
        <button className={'up-hojas-mas' + (cual === 'nueva' ? ' on' : '')} aria-current={cual === 'nueva' ? 'page' : undefined} onClick={() => setActiva('nueva')}>+ Hoja nueva</button>
      </nav>
    </div>
  )
}
