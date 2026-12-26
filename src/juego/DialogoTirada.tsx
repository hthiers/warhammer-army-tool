import { useEffect, useState } from 'react'
import styles from './DialogoTirada.module.css'

interface Props {
  titulo: string
  texto: string
  /** 1 para avanzar, 2 para cargar. */
  dados: 1 | 2
  onResultado: (total: number) => void
  onCancelar: () => void
}

const d6 = () => 1 + Math.floor(Math.random() * 6)

/** Tira en la app, o toca lo que salió en tus dados. */
export function DialogoTirada({ titulo, texto, dados, onResultado, onCancelar }: Props) {
  const [tirada, setTirada] = useState<number[] | null>(null)

  // Se muestra un momento antes de aplicarla, para alcanzar a verla.
  useEffect(() => {
    if (!tirada) return
    const t = setTimeout(() => onResultado(tirada.reduce((a, b) => a + b, 0)), 900)
    return () => clearTimeout(t)
  }, [tirada])

  const totales = Array.from({ length: dados * 5 + 1 }, (_, i) => dados + i)
  return (
    <div className={styles.fondo}>
      <div className={styles.caja} role="dialog" aria-modal="true" aria-label={titulo}>
        <strong className={styles.titulo}>{titulo}</strong>
        <p className={styles.texto}>{texto}</p>
        {tirada ? (
          <div className={styles.resultado}>
            {tirada.map((v, i) => (
              <span key={i} className={styles.dado}>
                {v}
              </span>
            ))}
            {dados === 2 && <span className={styles.total}>= {tirada[0] + tirada[1]}</span>}
          </div>
        ) : (
          <>
            <button className={styles.tirar} onClick={() => setTirada(Array.from({ length: dados }, d6))}>
              Tirar {dados}D6 en la app
            </button>
            <span className={styles.o}>
              {dados === 1 ? 'o toca lo que salió en tu dado' : 'o toca la suma de tus dos dados'}
            </span>
            <div className={styles.caras}>
              {totales.map(n => (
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
