import { useEffect, useState } from 'react'
import { Icono, TRAZOS } from '../mapa/Icono'

/** API de pantalla completa, con el prefijo que aún usan algunos navegadores. */
const raiz = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
const doc = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element }
const disponible = !!(raiz.requestFullscreen || raiz.webkitRequestFullscreen)
const activa = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement)

function alternar() {
  if (activa()) {
    if (doc.exitFullscreen) void doc.exitFullscreen()
    else doc.webkitExitFullscreen?.()
  } else if (raiz.requestFullscreen) {
    // Rechaza si el navegador no lo permite (p. ej. dentro de un marco): no pasa nada.
    raiz.requestFullscreen().catch(() => {})
  } else {
    raiz.webkitRequestFullscreen?.()
  }
}

/** Se pide sobre toda la página, así sigue activa al pasar de Despliegue a Jugar. */
export function BotonPantallaCompleta({ className }: { className: string }) {
  const [completa, setCompleta] = useState(activa)
  useEffect(() => {
    const f = () => setCompleta(activa())
    document.addEventListener('fullscreenchange', f)
    document.addEventListener('webkitfullscreenchange', f)
    return () => {
      document.removeEventListener('fullscreenchange', f)
      document.removeEventListener('webkitfullscreenchange', f)
    }
  }, [])
  if (!disponible) return null
  return (
    <button className={className} onClick={alternar} aria-label={completa ? 'Salir de pantalla completa' : 'Pantalla completa'}>
      <Icono d={completa ? TRAZOS.contraer : TRAZOS.expandir} />
    </button>
  )
}
