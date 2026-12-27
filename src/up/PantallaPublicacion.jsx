import Mesa from './Mesa.jsx'

// Publicación: el único lugar donde se escribe. Los datos, el texto de cada red, cómo se ve y aprobar, en orden.
// Entra entera en la pantalla: lo largo (el texto, la vista previa) se desplaza dentro de su columna.
export default function PantallaPublicacion({ foco, abrirFicha }) {
  return (
    <div className="up-publicacion">
      <Mesa key={foco ? `${foco.calendarioId ?? foco.fecha}-${foco.red}` : 'mesa'} foco={foco} abrirFicha={abrirFicha} />
    </div>
  )
}
