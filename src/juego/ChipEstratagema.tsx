import type { EstratagemaUsada } from '../partida/tipos'
import styles from './PanelAtaque.module.css'

export function ChipEstratagema({ e }: { e: EstratagemaUsada }) {
  return (
    <span className={styles.estratagema}>
      Estratagema: <strong>{e.nombre}</strong> · {e.pm} PM
    </span>
  )
}
