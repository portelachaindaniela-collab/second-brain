import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { NOMBRE_RED } from './hoy.mjs'
import { PROYECTOS, renglones, creadas, porRed, textosDe } from './ideas.mjs'

// Ideas: el plan de acción de cada proyecto. Las publicaciones y los textos se cuentan solos; el resto lo edita Daniela.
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

function Proyecto({ nombre, plan, salidas, variantes, guardar }) {
  const { piezas, total } = creadas(plan.piezas)
  const textos = textosDe(variantes)
  const arrancado = salidas.length || variantes.length || plan.piezas || plan.pasos || plan.reglas
  const parte = campo => ({ texto: plan[campo] ?? '', guardar: t => guardar({ [campo]: t }) })
  return (
    <article className={arrancado ? 'up-id up-id-llena' : 'up-id'}>
      <h3>{nombre}</h3>
      {!arrancado && <p className="up-hoy-gris">Todavía no hay nada hecho.</p>}
      {Boolean(arrancado) && (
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
      )}
      <div className={arrancado ? 'up-id-cols' : ''}>
        {Boolean(arrancado) && <>
          <Parte titulo={total ? `Se crearon ${total} piezas gráficas y audiovisuales` : 'Piezas gráficas y audiovisuales'} ayuda="Un renglón por tipo, con el número adelante. Por ejemplo: 5 placas: publicadas." {...parte('piezas')}>
            {piezas.length ? <ul className="up-id-piezas">{piezas.map((p, i) => <li key={i}><b>{p.cantidad}</b><span>{p.que}{p.nota && <small>{p.nota}</small>}</span></li>)}</ul> : <p className="up-hoy-gris">Todavía no hay nada.</p>}
          </Parte>
          <Parte titulo="Cómo se hizo" {...parte('pasos')}><Lista texto={plan.pasos} pasos /></Parte>
          <Parte titulo="Lo que funcionó y queda como regla" {...parte('reglas')}><Lista texto={plan.reglas} /></Parte>
        </>}
        <Parte titulo="Qué sigue" {...parte('sigue')}><Lista texto={plan.sigue} /></Parte>
      </div>
    </article>
  )
}

export default function Ideas() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const [planes, salidas, piezas] = await Promise.all([
      supabase.from('up_ideas').select('proyecto, piezas, pasos, reglas, sigue'),
      supabase.from('up_salidas').select('red, proyecto, publicada_at').not('proyecto', 'is', null),
      supabase.from('up_piezas_madre').select('up_materiales(proyecto), up_variantes(estado)').eq('elegida', true),
    ])
    const e = planes.error ?? salidas.error ?? piezas.error
    if (e) { setError(e.message); return }
    setDatos({ planes: planes.data, salidas: salidas.data, piezas: piezas.data }); setError('')
  }, [])
  useEffect(() => { cargar() }, [cargar])

  if (!datos) return error ? <div className="up-error">No se pudieron cargar las ideas: {error}</div> : <div className="up-vacio">Cargando…</div>
  const planDe = id => datos.planes.find(p => p.proyecto === id) ?? {}
  const guardarEn = proyecto => async cambio => {
    const { error: e } = await supabase.from('up_ideas').upsert({ proyecto, ...cambio }, { onConflict: 'owner_id,proyecto' })
    if (e) return e.message
    await cargar()
  }
  return (
    <div className="up-hoy">
      {error && <div className="up-error">No se pudo actualizar: {error}</div>}
      <h2>Ideas</h2>
      <p className="up-hoy-gris">El plan de acción de cada proyecto: qué se hizo, cómo y qué sigue.</p>
      <div className="up-ids">
      {PROYECTOS.map(p => (
        <Proyecto key={p.id} nombre={p.nombre} plan={planDe(p.id)} guardar={guardarEn(p.id)}
          salidas={datos.salidas.filter(s => s.proyecto === p.id)}
          variantes={datos.piezas.filter(x => x.up_materiales?.proyecto === p.id).flatMap(x => x.up_variantes)} />
      ))}
      <article className="up-id">
        <h3>La receta para el próximo</h3>
        <Parte titulo="Los pasos para repetir" texto={planDe('receta').pasos ?? ''} guardar={t => guardarEn('receta')({ pasos: t })}><Lista texto={planDe('receta').pasos} pasos /></Parte>
      </article>
      </div>
    </div>
  )
}
