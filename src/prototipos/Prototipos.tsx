import { useEffect } from 'react'
import { Calibracion } from './calibracion/Calibracion'
import { ProtoMapa } from './mapa/ProtoMapa'
import { ProtoTurno } from './mapa/ProtoTurno'
import { ProtoEnemigo } from './mapa/ProtoEnemigo'
import styles from './Prototipos.module.css'

// ─── Prototipos de la etapa 0 ─────────────────────────────────────────────────
//
// Pantallas desechables con datos falsos para validar la UI en la mesa antes de
// construirla. Se abren con `?proto=<nombre>`. Ver design/plan-rediseno-ui.md.

const PROTOTIPOS = [
  {
    id: 'calibracion',
    titulo: 'Calibración',
    desc: 'Ajusta el zoom de Chrome para ver los prototipos al tamaño físico de la tablet.',
  },
  {
    id: 'mapa',
    titulo: 'P1 · Mapa en modo juego',
    desc: 'Orientación, tamaño y estilo de fichas, gestos y zona tocable.',
  },
  {
    id: 'turno',
    titulo: 'P2 · Tu turno, guiado por fase',
    desc: 'Movimiento con contador de pendientes, tres formas de elegir acciones y deshacer.',
  },
  {
    id: 'enemigo',
    titulo: 'P3 · Turno enemigo, acción por acción',
    desc: 'Tarjeta por acción con flecha y destino en el mapa, ajuste si no cabe y cronómetro.',
  },
]

export function Prototipos({ nombre }: { nombre: string }) {
  // En tablet: sin "tirar para recargar" (perdería la mesa) ni zoom por doble toque
  // sobre los botones. El mapa además bloquea todos los gestos del navegador.
  useEffect(() => {
    const html = document.documentElement
    html.style.overscrollBehavior = 'none'
    html.style.touchAction = 'manipulation'
  }, [])

  if (nombre === 'calibracion') return <Calibracion />
  if (nombre === 'mapa') return <ProtoMapa />
  if (nombre === 'turno') return <ProtoTurno />
  if (nombre === 'enemigo') return <ProtoEnemigo />

  return (
    <div className={styles.indice}>
      <h1 className={styles.titulo}>Prototipos · etapa 0</h1>
      <p className={styles.intro}>
        Pantallas de prueba con datos falsos. No guardan nada de la partida real.
        Empieza por la calibración si pruebas desde el computador.
      </p>
      <ul className={styles.lista}>
        {PROTOTIPOS.map(p => (
          <li key={p.id}>
            <a className={styles.tarjeta} href={`?proto=${p.id}`}>
              <strong>{p.titulo}</strong>
              <span>{p.desc}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className={styles.volver} href="./">
        ← Volver a la app
      </a>
    </div>
  )
}
