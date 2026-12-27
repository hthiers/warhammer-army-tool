import type { EstratagemaUsada } from '../partida/tipos'
import styles from './PanelAtaque.module.css'

/** Tuyas que siguen en efecto: la app no las aplica, así que te las recuerda. */
export function Recordatorio({ usos }: { usos: EstratagemaUsada[] }) {
  return (
    <>
      {usos.map(e => (
        <p key={e.id} className={styles.recordatorio}>
          Usaste <strong>{e.nombre}</strong>. Aplícala tú: {e.efecto}
        </p>
      ))}
    </>
  )
}

export function ChipEstratagema({ e }: { e: EstratagemaUsada }) {
  return (
    <span className={styles.estratagema}>
      Estratagema: <strong>{e.nombre}</strong> · {e.pm} PM
    </span>
  )
}
