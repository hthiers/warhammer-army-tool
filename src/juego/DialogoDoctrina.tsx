import type { DoctrinaId } from '../data/spacemarines/reglasFaccion'
import { DOCTRINAS_COMBATE } from '../data/spacemarines/reglasFaccion'
import base from './DialogoMarcador.module.css'
import styles from './DialogoDoctrina.module.css'

interface Props {
  usadas: string[]
  onElegir: (id: DoctrinaId) => void
  onCerrar: () => void
}

/** Una por batalla cada una, hasta tu próxima fase de mando. */
export function DialogoDoctrina({ usadas, onElegir, onCerrar }: Props) {
  return (
    <div className={base.fondo} onPointerDown={e => e.target === e.currentTarget && onCerrar()}>
      <div className={base.caja} role="dialog" aria-modal="true" aria-label="Doctrina de combate">
        <h2 className={base.titulo}>Doctrina de combate</h2>
        <p className={styles.texto}>Dura hasta tu próxima fase de mando. Cada una se usa una vez por batalla.</p>
        {DOCTRINAS_COMBATE.map(d => (
          <button key={d.id} className={styles.opcion} disabled={usadas.includes(d.id)} onClick={() => onElegir(d.id)}>
            <strong>{d.nombre}</strong>
            {usadas.includes(d.id) ? 'Ya la usaste en esta batalla.' : d.efecto}
          </button>
        ))}
        <button className={base.cerrar} onClick={onCerrar}>
          Ahora no
        </button>
      </div>
    </div>
  )
}
