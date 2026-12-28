import { useEffect, useState } from 'react'
import styles from './DialogoTirada.module.css'

interface Props {
  titulo: string
  texto: string
  dados: number
  /** Cuántos sacaron 1 o 2. */
  onResultado: (fallos: number) => void
  onCancelar: () => void
}

const falla = (d: number) => d <= 2

/** Tiradas de riesgo (06.03): en la app, o toca cuántas fallaste con tus dados. */
export function DialogoRiesgo({ titulo, texto, dados, onResultado, onCancelar }: Props) {
  const [tirada, setTirada] = useState<number[] | null>(null)

  useEffect(() => {
    if (!tirada) return
    const t = setTimeout(() => onResultado(tirada.filter(falla).length), 1400)
    return () => clearTimeout(t)
  }, [tirada])

  return (
    <div className={styles.fondo}>
      <div className={styles.caja} role="dialog" aria-modal="true" aria-label={titulo}>
        <strong className={styles.titulo}>{titulo}</strong>
        <p className={styles.texto}>{texto}</p>
        {tirada ? (
          <>
            <div className={styles.resultado}>
              {tirada.map((v, i) => (
                <span key={i} className={styles.dado} style={falla(v) ? { color: '#fff', background: '#b23a3a' } : undefined}>
                  {v}
                </span>
              ))}
            </div>
            <span className={styles.o}>Fallan {tirada.filter(falla).length}</span>
          </>
        ) : (
          <>
            <button
              className={styles.tirar}
              onClick={() => setTirada(Array.from({ length: dados }, () => 1 + Math.floor(Math.random() * 6)))}
            >
              Tirar {dados}D6 en la app
            </button>
            <span className={styles.o}>o toca cuántos sacaron 1 o 2</span>
            <div className={styles.caras}>
              {Array.from({ length: dados + 1 }, (_, n) => (
                <button key={n} className={styles.cara} onClick={() => onResultado(n)}>
                  {n}
                </button>
              ))}
            </div>
            <button className={styles.cancelar} onClick={onCancelar}>
              Cancelar
            </button>
          </>
        )}
      </div>
    </div>
  )
}
