import { useCallback } from 'react'
import type { MisionPartida, Partida, PasoPreparar } from '../partida/tipos'
import { PASOS_PREPARAR } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import type { Listas } from '../partida/usePartida'
import { BotonPantallaCompleta } from './BotonPantallaCompleta'
import { PasoEjercito } from './PasoEjercito'
import { PasoMision } from './PasoMision'
import { PasoDespliegue } from './PasoDespliegue'
import styles from './Preparar.module.css'

// ─── Preparar (asistente) ────────────────────────────────────────────────────
//
// Cuatro pasos en orden. Se puede volver a cualquiera; avanzar pide que el paso
// actual esté completo; empezar a jugar, que estén todos.

const PASOS: Record<PasoPreparar, { titulo: string; descripcion: string }> = {
  ejercito: {
    titulo: 'Tu ejército',
    descripcion: 'Elige una lista guardada o arma una nueva: facción, destacamentos y unidades.',
  },
  enemigo: {
    titulo: 'El enemigo',
    descripcion: 'La fuerza que juega la IA. También puede salir de una lista guardada.',
  },
  mision: {
    titulo: 'Misión',
    descripcion: 'Misión o escenario: trae las medidas de la mesa, el layout y quién empieza.',
  },
  despliegue: {
    titulo: 'Despliegue',
    descripcion: 'Terreno y zonas en el mapa. Despliegas tus unidades; la IA propone las suyas.',
  },
}

interface Props {
  partida: Partida
  /** Estado al que volvería deshacer. */
  anterior: Partida | null
  listas: Listas
  despachar: (a: AccionEstado) => void
  onSalir: () => void
}

export function Preparar({ partida, anterior, listas: { listas, guardar, borrar }, despachar, onSalir }: Props) {
  const paso = partida.preparacion.paso
  const i = PASOS_PREPARAR.indexOf(paso)
  const ir = (p: PasoPreparar) => despachar({ tipo: 'irAPaso', paso: p })
  const { ejercito, enemigo, mision } = partida.preparacion
  const completo: Record<PasoPreparar, boolean> = {
    ejercito: ejercito !== null,
    enemigo: enemigo !== null,
    mision: mision !== null,
    despliegue: partida.mesa.unidades.length > 0,
  }
  const fijarMision = useCallback(
    (m: MisionPartida, mesa: Partial<Partida['mesa']>) => despachar({ tipo: 'fijarMision', mision: m, mesa }),
    [despachar]
  )

  return (
    <div className={styles.pantalla}>
      <header className={styles.barra}>
        <button className={styles.volver} onClick={onSalir}>
          ← Inicio
        </button>
        <h1 className={styles.titulo}>Preparar partida</h1>
        <BotonPantallaCompleta className={styles.completa} />
      </header>

      <nav className={styles.pasos} aria-label="Pasos">
        {PASOS_PREPARAR.map((p, j) => (
          <button
            key={p}
            className={j === i ? styles.pasoActual : completo[p] ? styles.pasoHecho : styles.paso}
            onClick={() => ir(p)}
            aria-current={j === i ? 'step' : undefined}
          >
            <span className={styles.numero}>{j + 1}</span>
            <span className={styles.nombrePaso}>{PASOS[p].titulo}</span>
          </button>
        ))}
      </nav>

      <main className={styles.cuerpo}>
        <h2 className={styles.tituloPaso}>{PASOS[paso].titulo}</h2>
        <p className={styles.descripcion}>{PASOS[paso].descripcion}</p>
        {paso === 'ejercito' || paso === 'enemigo' ? (
          <PasoEjercito
            key={paso}
            bando={paso === 'ejercito' ? 'propio' : 'oponente'}
            elegido={paso === 'ejercito' ? ejercito : enemigo}
            listas={listas}
            onGuardarLista={guardar}
            onBorrarLista={borrar}
            onElegir={e => despachar(paso === 'ejercito' ? { tipo: 'fijarEjercito', ejercito: e } : { tipo: 'fijarEnemigo', enemigo: e })}
          />
        ) : paso === 'mision' ? (
          <PasoMision elegida={mision} onFijar={fijarMision} />
        ) : (
          <PasoDespliegue
            partida={partida}
            // Solo deshace cambios del despliegue: antes de él la mesa estaba vacía.
            puedeDeshacer={(anterior?.mesa.unidades.length ?? 0) > 0}
            despachar={despachar}
          />
        )}
      </main>

      <footer className={styles.pie}>
        <button className={styles.anterior} disabled={i === 0} onClick={() => ir(PASOS_PREPARAR[i - 1])}>
          Anterior
        </button>
        {i < PASOS_PREPARAR.length - 1 ? (
          <button className={styles.siguiente} disabled={!completo[paso]} onClick={() => ir(PASOS_PREPARAR[i + 1])}>
            Siguiente
          </button>
        ) : (
          <button
            className={styles.siguiente}
            disabled={!PASOS_PREPARAR.every(p => completo[p])}
            onClick={() => despachar({ tipo: 'comenzarJuego' })}
          >
            Empezar a jugar
          </button>
        )}
      </footer>
    </div>
  )
}
