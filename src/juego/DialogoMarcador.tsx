import type { Lado } from '../types/tablero'
import type { Partida } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import styles from './DialogoMarcador.module.css'

interface Props {
  juego: Partida['juego']
  despachar: (a: AccionEstado) => void
  onCerrar: () => void
}

/** Puntos de victoria y de mando de ambos bandos. */
export function DialogoMarcador({ juego, despachar, onCerrar }: Props) {
  const fila = (nombre: string, cual: 'pv' | 'pm', lado: Lado) => {
    const sumar = (n: number) => despachar({ tipo: 'sumarPuntos', lado, [cual]: n })
    return (
      <div className={styles.fila}>
        <span className={styles.nombre}>{nombre}</span>
        <button className={styles.paso} onClick={() => sumar(-1)} disabled={juego[cual][lado] === 0} aria-label={`Restar 1: ${nombre}`}>
          −
        </button>
        <span className={styles.valor}>{juego[cual][lado]}</span>
        <button className={styles.paso} onClick={() => sumar(1)} aria-label={`Sumar 1: ${nombre}`}>
          +
        </button>
        {cual === 'pv' && (
          <button className={styles.paso} onClick={() => sumar(5)} aria-label={`Sumar 5: ${nombre}`}>
            +5
          </button>
        )}
      </div>
    )
  }
  return (
    <div className={styles.fondo} onPointerDown={e => e.target === e.currentTarget && onCerrar()}>
      <div className={styles.caja} role="dialog" aria-modal="true" aria-label="Marcador">
        <h2 className={styles.titulo}>Puntos de victoria</h2>
        {fila('Tú', 'pv', 'propio')}
        {fila('La IA', 'pv', 'oponente')}
        <h2 className={styles.titulo}>Puntos de mando</h2>
        {fila('Tú', 'pm', 'propio')}
        {fila('La IA', 'pm', 'oponente')}
        <button className={styles.cerrar} onClick={onCerrar}>
          Listo
        </button>
      </div>
    </div>
  )
}
