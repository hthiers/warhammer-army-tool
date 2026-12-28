import panel from './PanelAtaque.module.css'
import styles from './TarjetaIA.module.css'

interface Props {
  nombre: string
  /** Por qué no puede llegar donde está puesta; null si puede. */
  motivo: string | null
  rapido: boolean
  arriba: boolean
  onCancelar: () => void
  onConfirmar: () => void
}

/** Una unidad tuya que llega desde las reservas: la arrastras y confirmas. */
export function TarjetaLlegada({ nombre, motivo, rapido, arriba, onCancelar, onConfirmar }: Props) {
  return (
    <div className={`${styles.tarjeta} ${arriba ? styles.arriba : styles.abajo}`} role="group" aria-label="Llegada desde reservas">
      <strong className={styles.texto}>{nombre} llega desde las reservas</strong>
      <span aria-live="polite">
        {motivo ??
          (rapido
            ? 'Con Despliegue rápido: cualquier punto a más de 8" de todo enemigo. Después no mueve, pero puede disparar y cargar.'
            : 'A 6" o menos de un borde y a más de 8" de todo enemigo. Después no mueve, pero puede disparar y cargar.')}
      </span>
      <div className={panel.fila}>
        <button className={panel.boton} onClick={onCancelar}>
          Todavía no
        </button>
        <button className={panel.principal} disabled={motivo !== null} onClick={onConfirmar}>
          Llega aquí
        </button>
      </div>
    </div>
  )
}
