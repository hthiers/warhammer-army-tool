import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import styles from './Dialogo.module.css'

// Diálogo propio en vez de `confirm()`: el nativo bloquea la página, se ve distinto
// en cada navegador y en una PWA a pantalla completa saca de la inmersión.

interface Props {
  titulo: string
  children?: ReactNode
  confirmar: string
  cancelar?: string
  /** Pinta el botón de confirmar en rojo cuando la acción borra algo. */
  peligroso?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

export function Dialogo(props: Props) {
  const { titulo, children, confirmar, cancelar = 'Cancelar', peligroso, onConfirmar, onCancelar } = props
  const cancelarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // El foco va a la opción segura: un toque accidental no borra nada.
    cancelarRef.current?.focus()
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCancelar])

  return (
    <div className={styles.fondo} onPointerDown={e => e.target === e.currentTarget && onCancelar()}>
      <div className={styles.caja} role="alertdialog" aria-modal="true" aria-labelledby="dialogo-titulo">
        <h2 id="dialogo-titulo" className={styles.titulo}>
          {titulo}
        </h2>
        {children && <div className={styles.cuerpo}>{children}</div>}
        <div className={styles.botones}>
          <button ref={cancelarRef} className={styles.boton} onClick={onCancelar}>
            {cancelar}
          </button>
          <button className={peligroso ? styles.botonPeligro : styles.botonPrincipal} onClick={onConfirmar}>
            {confirmar}
          </button>
        </div>
      </div>
    </div>
  )
}
