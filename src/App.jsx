import { useEffect, useRef, useState } from 'react'
import { analyze, SAMPLE, TYPE_OPTIONS } from './analyzer.js'
import { readFiles } from './reader.js'
import { CONTACT_EMAIL, CONTACT_WHATSAPP, PRICES } from './config.js'

function useRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, '') || 'inicio'
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

const go = (r) => { window.location.hash = `/${r}` }
const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

const btnDark = 'inline-flex items-center justify-center rounded-full bg-ink text-white font-semibold px-7 py-4 min-h-11 hover:bg-[#2B3160] transition-colors cursor-pointer'
const btnLine = 'inline-flex items-center justify-center rounded-full border-2 border-ink font-semibold px-6 py-3.5 min-h-11 hover:bg-white transition-colors cursor-pointer'

function Logo() {
  return (
    <button onClick={() => go('inicio')} className="flex items-center gap-2.5 font-display font-bold text-[22px] cursor-pointer" aria-label="Letra Chica, ir al inicio">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /><path d="M8 13h8" /><path d="M8 17h5" /></svg>
      <span>Letra <span className="bg-marker px-1">Chica</span></span>
    </button>
  )
}

function Header({ route }) {
  const onLanding = route === 'inicio'
  const link = 'font-medium hover:underline cursor-pointer'
  return (
    <header className="max-w-[1160px] mx-auto px-6 py-6 flex flex-wrap gap-4 items-center justify-between">
      <Logo />
      <nav className="flex flex-wrap gap-6 items-center text-[15px]">
        {onLanding && <button className={link} onClick={() => scrollTo('como')}>Cómo funciona</button>}
        {onLanding && <button className={link} onClick={() => scrollTo('precios')}>Precios</button>}
        {onLanding && <button className={link} onClick={() => scrollTo('quienes')}>Quiénes somos</button>}
        {!onLanding && <button className={link} onClick={() => go('inicio')}>Inicio</button>}
        <button className="rounded-full bg-ink text-white px-5 py-3 font-semibold cursor-pointer" onClick={() => go('analizar')}>Subir un contrato</button>
      </nav>
    </header>
  )
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="max-w-[1160px] mx-auto px-6 py-7 text-[13px] text-muted">
        Letra Chica · Buenos Aires · La lectura automática es orientativa y no reemplaza el asesoramiento de una abogada matriculada. Tus documentos se leen en tu dispositivo: no los guardamos ni los subimos a ningún servidor.
      </div>
    </footer>
  )
}

const DOT = { ojo: 'bg-coral', info: 'bg-mint' }

function FlagCard({ f, n }) {
  return (
    <article className="flex gap-3.5 items-start p-4 rounded-xl bg-paper">
      <span className={`flex-none w-7 h-7 rounded-full ${DOT[f.level]} font-bold text-sm flex items-center justify-center`} aria-hidden="true">{n}</span>
      <div className="flex flex-col gap-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="m-0 font-semibold text-[15px]">{f.title}</h4>
          <span className="text-xs font-semibold text-muted">{f.level === 'ojo' ? 'Mirá bien' : 'Bueno saberlo'}</span>
        </div>
        <p className="m-0 text-sm leading-relaxed text-ink-soft">{f.explain}</p>
        {f.snippet && (
          <blockquote className="m-0 mt-1 text-[13px] leading-relaxed text-muted border-l-0 bg-white rounded-lg px-3 py-2">
            <span className="sr-only">Lo que dice el contrato: </span>“{f.snippet.before} <mark>{f.snippet.hit}</mark> {f.snippet.after}”
          </blockquote>
        )}
      </div>
    </article>
  )
}

function Landing() {
  const demo = analyze(SAMPLE).flags.filter((f) => f.level === 'ojo').slice(0, 3)
  const steps = [
    ['01', 'Subís el documento', 'PDF, foto o el texto copiado del contrato, la póliza o la carta que te llegó.'],
    ['02', 'Te lo explicamos', 'Un resumen claro con los puntos que te pueden complicar, marcados en el texto.'],
    ['03', 'Decidís con tranquilidad', 'Firmás, negociás o pedís que lo revise una abogada.'],
  ]
  const docs = ['Contratos de alquiler', 'Pólizas de auto y hogar', 'Seguros de vida', 'Contratos de trabajo', 'Cartas documento', 'Reclamos a aseguradoras']
  return (
    <>
      <section className="max-w-[1160px] mx-auto px-6 pt-10 pb-18 flex flex-wrap gap-12 items-center">
        <div className="flex-[1_1_480px] min-w-0 flex flex-col gap-6">
          <p className="m-0 text-sm font-semibold tracking-[0.08em] uppercase text-muted">Contratos, seguros y trámites, en criollo</p>
          <h1 className="m-0 text-[44px] sm:text-[60px] leading-[1.05] font-bold">Antes de firmar, <span className="bg-marker px-1.5 box-decoration-clone">leé la letra chica.</span></h1>
          <p className="m-0 text-[19px] leading-relaxed text-ink-soft max-w-[520px]">Subí tu contrato de alquiler, tu póliza o tu contrato de trabajo. Te explicamos qué dice de verdad, qué te conviene mirar y, si hace falta, lo revisa una abogada.</p>
          <div className="flex flex-wrap gap-3">
            <button className={btnDark} onClick={() => go('analizar')}>Subir mi contrato</button>
            <button className={btnLine} onClick={() => go('analizar?ejemplo')}>Probar con un ejemplo</button>
          </div>
        </div>
        <div className="flex-[1_1_400px] min-w-0 bg-white rounded-[20px] p-7 shadow-[0_20px_50px_rgba(27,31,59,0.12)] flex flex-col gap-4">
          <div className="flex justify-between items-center gap-3">
            <h3 className="m-0 text-xl">Contrato de alquiler</h3>
            <span className="text-[13px] font-semibold bg-mist px-3 py-1.5 rounded-full">Ejemplo</span>
          </div>
          <p className="m-0 text-[15px] text-muted">Lo leímos entero. Esto es lo que tenés que mirar:</p>
          {demo.map((f, i) => (
            <div key={f.id} className="flex gap-3.5 items-start p-3.5 rounded-xl bg-paper">
              <span className={`flex-none w-7 h-7 rounded-full ${i === 1 ? 'bg-marker' : i === 2 ? 'bg-mint' : 'bg-coral'} font-bold text-sm flex items-center justify-center`} aria-hidden="true">{i + 1}</span>
              <div className="flex flex-col gap-1">
                <strong className="text-[15px]">{f.title}</strong>
                <span className="text-sm leading-snug text-ink-soft">{f.explain}</span>
              </div>
            </div>
          ))}
          <button className="text-center bg-marker p-3.5 rounded-xl font-semibold cursor-pointer" onClick={() => go('revision')}>Que lo revise una abogada</button>
        </div>
      </section>

      <section id="como" className="bg-ink text-white">
        <div className="max-w-[1160px] mx-auto px-6 py-18 flex flex-col gap-10">
          <h2 className="m-0 text-[40px]">Cómo funciona</h2>
          <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
            {steps.map(([n, t, d]) => (
              <div key={n} className="border border-white/20 rounded-2xl p-7 flex flex-col gap-3">
                <span className="font-display text-[44px] font-bold text-marker">{n}</span>
                <h3 className="m-0 text-[22px]">{t}</h3>
                <p className="m-0 text-base leading-relaxed text-[#D5D8E8]">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="precios" className="max-w-[1160px] mx-auto px-6 py-20 flex flex-col gap-10">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-[40px]">Qué podés pedir</h2>
          <p className="m-0 text-lg text-ink-soft">Empezás gratis. Pagás solo si querés que lo vea una profesional.</p>
        </div>
        <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
          <Plan title="Lectura automática" price="Gratis" text="Resumen en lenguaje simple y lista de puntos a mirar, al instante. Tu documento no sale de tu dispositivo." cta="Subir mi contrato" onClick={() => go('analizar')} />
          <Plan featured title="Revisión por abogada" price={PRICES.revision || 'A confirmar'} text="Una abogada lee tu contrato o póliza y te marca qué cambiar o negociar antes de firmar. Respuesta en 48 h." cta="Pedir revisión" onClick={() => go('revision')} />
          <Plan title="Consulta por video" price={PRICES.consulta || 'A confirmar'} text="30 minutos para sacarte las dudas sobre tu caso, tu seguro o un reclamo." cta="Pedir consulta" onClick={() => go('revision?consulta')} />
        </div>
        <ul className="flex flex-wrap gap-2.5 list-none p-0 m-0">
          {docs.map((d) => <li key={d} className="text-sm font-medium bg-mist px-4 py-2.5 rounded-full">{d}</li>)}
        </ul>
      </section>

      <section id="quienes" className="max-w-[1160px] mx-auto px-6 pb-20 flex flex-wrap gap-6">
        <div className="flex-[1_1_320px] min-w-0 bg-white rounded-[20px] p-8 flex flex-col gap-2.5">
          <h3 className="m-0 text-[22px]">Lo legal y los seguros</h3>
          <p className="m-0 leading-relaxed text-ink-soft">Abogada con experiencia en seguros. Sabe dónde se esconden las exclusiones y cómo se reclama un siniestro.</p>
        </div>
        <div className="flex-[1_1_320px] min-w-0 bg-white rounded-[20px] p-8 flex flex-col gap-2.5">
          <h3 className="m-0 text-[22px]">Que se entienda</h3>
          <p className="m-0 leading-relaxed text-ink-soft">Comunicadora. Convierte el lenguaje de contrato en algo que se lee en dos minutos, sin perder lo importante.</p>
        </div>
      </section>

      <section className="max-w-[1160px] mx-auto px-6 pb-24">
        <div className="bg-marker rounded-3xl px-10 py-14 flex flex-wrap gap-6 items-center justify-between">
          <div className="flex-[1_1_420px] min-w-0 flex flex-col gap-2.5">
            <h2 className="m-0 text-4xl">¿Tenés algo para firmar?</h2>
            <p className="m-0 text-[17px]">Subí el PDF o una foto. La primera lectura es gratis.</p>
          </div>
          <button className={btnDark} onClick={() => go('analizar')}>Subir mi contrato</button>
        </div>
      </section>
    </>
  )
}

function Plan({ title, price, text, cta, onClick, featured }) {
  return (
    <div className={`bg-white rounded-[20px] p-8 flex flex-col gap-3.5 ${featured ? 'border-[3px] border-ink' : 'border border-line'}`}>
      {featured && <span className="self-start text-[13px] font-semibold bg-marker px-3 py-1.5 rounded-full">El más pedido</span>}
      <h3 className="m-0 text-[22px]">{title}</h3>
      <p className="m-0 text-[32px] font-bold font-display">{price}</p>
      <p className="m-0 text-[15px] leading-relaxed text-ink-soft flex-1">{text}</p>
      <button className={featured ? btnDark : btnLine} onClick={onClick}>{cta}</button>
    </div>
  )
}

function Analizar({ withSample }) {
  const [mode, setMode] = useState('archivo')
  const [text, setText] = useState(withSample ? SAMPLE : '')
  const [forced, setForced] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef(null)
  const resultRef = useRef(null)

  useEffect(() => {
    if (withSample) { setMode('texto'); run(SAMPLE) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withSample])

  function run(t, type = forced) {
    setError('')
    if (t.replace(/\s/g, '').length < 40) {
      setError('No encontramos texto suficiente. Si es una foto, probá con más luz y el papel derecho.')
      setResult(null)
      return
    }
    const r = analyze(t, type || undefined)
    setResult(r)
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  async function onFiles(files) {
    if (!files?.length) return
    setError(''); setResult(null)
    try {
      const t = await readFiles(files, setStatus)
      setText(t)
      setStatus('')
      run(t)
    } catch (e) {
      setStatus('')
      setError(e.message || 'No pudimos leer el archivo.')
    }
  }

  const ojos = result?.flags.filter((f) => f.level === 'ojo').length ?? 0
  const tab = (m) => `px-5 py-2.5 rounded-full font-semibold text-[15px] cursor-pointer ${mode === m ? 'bg-ink text-white' : 'bg-mist'}`

  return (
    <main className="max-w-[880px] mx-auto px-6 pt-6 pb-20 flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="m-0 text-4xl sm:text-5xl font-bold">Leamos tu <span className="bg-marker px-1.5">letra chica</span></h1>
        <p className="m-0 text-lg text-ink-soft">Subí un PDF o una foto, o pegá el texto. Se lee en tu dispositivo: no se guarda ni se sube a ningún lado.</p>
      </div>

      <div className="bg-white rounded-[20px] p-6 sm:p-8 flex flex-col gap-5 shadow-[0_10px_30px_rgba(27,31,59,0.08)]">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Cómo cargar el documento">
          <button role="tab" aria-selected={mode === 'archivo'} className={tab('archivo')} onClick={() => setMode('archivo')}>Subir archivo</button>
          <button role="tab" aria-selected={mode === 'texto'} className={tab('texto')} onClick={() => setMode('texto')}>Pegar texto</button>
        </div>

        {mode === 'archivo' ? (
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files) }}
            className={`rounded-2xl border-2 border-dashed ${drag ? 'border-ink bg-marker/30' : 'border-line bg-paper'} p-10 flex flex-col items-center gap-4 text-center`}
          >
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M20 16v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3" /></svg>
            <p className="m-0 font-semibold">Arrastrá el archivo acá</p>
            <p className="m-0 text-sm text-muted">PDF o fotos (podés elegir varias, una por página)</p>
            <input ref={fileRef} id="file" type="file" accept="application/pdf,image/*,.txt" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            <label htmlFor="file" className={btnDark}>Elegir archivo o sacar foto</label>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <label htmlFor="texto" className="font-semibold">Texto del documento</label>
            <textarea id="texto" value={text} onChange={(e) => setText(e.target.value)} rows={10} placeholder="Pegá acá el contrato o la póliza…" className="w-full rounded-xl border border-line bg-paper p-4 text-[15px] leading-relaxed focus:outline-2 focus:outline-ink" />
            <div className="flex flex-wrap gap-3">
              <button className={btnDark} onClick={() => run(text)}>Leer</button>
              <button className={btnLine} onClick={() => { setText(SAMPLE); run(SAMPLE) }}>Usar un ejemplo</button>
            </div>
          </div>
        )}

        {status && <p className="m-0 text-[15px] font-medium flex items-center gap-2" role="status"><span className="inline-block w-3 h-3 rounded-full bg-marker animate-pulse" aria-hidden="true" />{status}</p>}
        {error && <p className="m-0 text-[15px] font-medium text-[#A4262C]" role="alert">{error}</p>}
      </div>

      {result && (
        <section ref={resultRef} className="flex flex-col gap-5 scroll-mt-6" aria-live="polite">
          {result.type ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <p className="m-0 text-sm font-semibold uppercase tracking-[0.08em] text-muted">Detectamos</p>
                  <h2 className="m-0 text-3xl">{result.label}</h2>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <span>¿No es esto?</span>
                  <select value={forced || result.type} onChange={(e) => { setForced(e.target.value); run(text, e.target.value) }} className="rounded-lg border border-line bg-white px-3 py-2 min-h-11">
                    {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              </div>
              <p className="m-0 text-lg">
                {ojos > 0 ? <>Encontramos <strong>{ojos} {ojos === 1 ? 'punto' : 'puntos'} para mirar bien</strong> y {result.flags.length - ojos} para tener en cuenta.</> : 'No encontramos nada alarmante en lo que pudimos leer. Igual revisá lo de abajo.'}
              </p>
              <div className="bg-white rounded-[20px] p-5 sm:p-6 flex flex-col gap-3">
                {result.flags.map((f, i) => <FlagCard key={f.id} f={f} n={i + 1} />)}
                {result.missing.map((m) => (
                  <article key={m.title} className="flex gap-3.5 items-start p-4 rounded-xl border-2 border-dashed border-line">
                    <span className="flex-none w-7 h-7 rounded-full bg-mist font-bold text-sm flex items-center justify-center" aria-hidden="true">?</span>
                    <div className="flex flex-col gap-1">
                      <h4 className="m-0 font-semibold text-[15px]">{m.title}</h4>
                      <p className="m-0 text-sm leading-relaxed text-ink-soft">{m.explain}</p>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="bg-white rounded-[20px] p-6 flex flex-col gap-3">
              <h2 className="m-0 text-2xl">No reconocimos el tipo de documento</h2>
              <p className="m-0 text-ink-soft">Elegí qué es y lo leemos de nuevo:</p>
              <div className="flex flex-wrap gap-2">
                {TYPE_OPTIONS.map((o) => <button key={o.value} className={btnLine} onClick={() => { setForced(o.value); run(text, o.value) }}>{o.label}</button>)}
              </div>
            </div>
          )}
          <div className="bg-ink text-white rounded-[20px] p-7 flex flex-wrap items-center justify-between gap-4">
            <div className="flex-[1_1_360px] flex flex-col gap-1.5">
              <h3 className="m-0 text-2xl">¿Querés estar segura antes de firmar?</h3>
              <p className="m-0 text-[#D5D8E8]">La lectura automática te orienta. Una abogada te dice qué negociar.</p>
            </div>
            <button className="inline-flex items-center justify-center rounded-full bg-marker text-ink font-semibold px-7 py-4 cursor-pointer" onClick={() => go(`revision?${result.type || ''}`)}>Pedir revisión</button>
          </div>
        </section>
      )}
    </main>
  )
}

function Revision({ preset }) {
  const [form, setForm] = useState({ nombre: '', contacto: '', tipo: preset === 'consulta' ? 'consulta' : (preset || 'alquiler'), detalle: '' })
  const [sent, setSent] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const hasContact = CONTACT_EMAIL || CONTACT_WHATSAPP
  const tipoLabel = form.tipo === 'consulta' ? 'Consulta por video' : `Revisión: ${TYPE_OPTIONS.find((o) => o.value === form.tipo)?.label || form.tipo}`
  const body = `Hola, soy ${form.nombre}.\nQuiero: ${tipoLabel}.\nMi contacto: ${form.contacto}\n\n${form.detalle}`

  function submit(e) {
    e.preventDefault()
    if (CONTACT_WHATSAPP) {
      window.open(`https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(body)}`, '_blank', 'noopener')
    } else if (CONTACT_EMAIL) {
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Letra Chica — ${tipoLabel}`)}&body=${encodeURIComponent(body)}`
    }
    setSent(true)
  }

  const field = 'w-full rounded-xl border border-line bg-paper px-4 py-3 min-h-11 text-[15px] focus:outline-2 focus:outline-ink'
  return (
    <main className="max-w-[720px] mx-auto px-6 pt-6 pb-20 flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="m-0 text-4xl sm:text-5xl font-bold">Que lo revise <span className="bg-marker px-1.5">una abogada</span></h1>
        <p className="m-0 text-lg text-ink-soft">Contanos qué tenés que firmar. Te respondemos con el precio y el plazo antes de empezar.</p>
      </div>
      {sent && hasContact ? (
        <div className="bg-white rounded-[20px] p-8 flex flex-col gap-3">
          <h2 className="m-0 text-2xl">¡Listo!</h2>
          <p className="m-0 text-ink-soft">Se abrió {CONTACT_WHATSAPP ? 'WhatsApp' : 'tu correo'} con el mensaje armado. Mandalo y adjuntá el documento ahí.</p>
          <button className={btnLine} onClick={() => setSent(false)}>Volver al formulario</button>
        </div>
      ) : (
        <form onSubmit={submit} className="bg-white rounded-[20px] p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="nombre" className="font-semibold">Tu nombre</label>
            <input id="nombre" required value={form.nombre} onChange={set('nombre')} className={field} autoComplete="name" />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="contacto" className="font-semibold">Mail o WhatsApp</label>
            <input id="contacto" required value={form.contacto} onChange={set('contacto')} className={field} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="tipo" className="font-semibold">¿Qué necesitás?</label>
            <select id="tipo" value={form.tipo} onChange={set('tipo')} className={field}>
              {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>Revisión de {o.label.toLowerCase()}</option>)}
              <option value="consulta">Consulta por video (30 min)</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="detalle" className="font-semibold">Contanos un poco</label>
            <textarea id="detalle" rows={5} value={form.detalle} onChange={set('detalle')} placeholder="Ej: me ofrecen este alquiler y firmo el viernes, me preocupa el aumento…" className={field} />
          </div>
          {!hasContact && <p className="m-0 text-sm text-[#A4262C]" role="alert">Todavía no configuramos el canal de contacto. Volvé a intentar en unos días.</p>}
          <button type="submit" disabled={!hasContact} className={`${btnDark} disabled:opacity-50 disabled:cursor-not-allowed`}>Enviar pedido</button>
        </form>
      )}
    </main>
  )
}

export default function App() {
  const route = useRoute()
  const [page, query] = route.split('?')
  return (
    <div className="min-h-screen flex flex-col">
      <Header route={page} />
      <div className="flex-1">
        {page === 'analizar' ? <Analizar key={route} withSample={query === 'ejemplo'} />
          : page === 'revision' ? <Revision key={route} preset={query} />
          : <Landing />}
      </div>
      <Footer />
    </div>
  )
}
