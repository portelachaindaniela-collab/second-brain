import { useEffect, useState } from 'react'
import { hayVersionNueva } from './versionNueva.mjs'

// Una ventana que queda abierta sigue con la versión vieja. No se recarga sola, para no perder algo a medio escribir.
const CADA = 5 * 60 * 1000

export default function AvisoVersion() {
  const [hay, setHay] = useState(false)
  useEffect(() => {
    const abierta = document.querySelector('script[type="module"][src]')?.src
    async function mirar() {
      try {
        const r = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' })
        if (r.ok && hayVersionNueva(abierta, await r.text())) setHay(true)
      } catch { /* sin internet: se mira la próxima */ }
    }
    const t = setInterval(mirar, CADA)
    window.addEventListener('focus', mirar)
    return () => { clearInterval(t); window.removeEventListener('focus', mirar) }
  }, [])
  if (!hay) return null
  return (
    <div className="aviso-version" role="status">
      <span>Hay una versión nueva.</span>
      <button className="btn-primary" onClick={() => window.location.reload()}>Actualizar</button>
    </div>
  )
}
