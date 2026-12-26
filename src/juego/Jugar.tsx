import { useMemo, useState } from 'react'
import type { Fase } from '../types/tablero'
import type { Partida } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import { MapaJuego } from '../mapa/MapaJuego'
import { TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../mapa/dispositivos'
import styles from './Jugar.module.css'

// ─── Jugar (base de la etapa 3) ──────────────────────────────────────────────
//
// Mapa a pantalla completa con la barra de ronda, turno y fase. Por ahora solo
// mueves tus fichas en tu fase de movimiento y avanzas de fase; las acciones
// guiadas (P2), el turno de la IA (P3), ataques y consulta llegan en la etapa 3.

const NOMBRE_FASE: Record<Fase, string> = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
  final: 'Final',
}

interface Props {
  partida: Partida
  puedeDeshacer: boolean
  despachar: (a: AccionEstado) => void
  onSalir: () => void
}

export function Jugar({ partida, puedeDeshacer, despachar, onSalir }: Props) {
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [encuadrar, setEncuadrar] = useState(0)
  const radioToquePx = useMemo(() => (TOQUE_MIN_MM * pxPorMm(cargarDispositivo())) / 2, [])
  const { juego } = partida
  const tuTurno = juego.turnoDe === 'propio'
  const mueves = tuTurno && juego.fase === 'movimiento'

  // Solo se arrastran tus fichas, y solo en tu fase de movimiento.
  const bloqueadas = useMemo(
    () =>
      new Set(partida.mesa.unidades.filter(u => !mueves || u.bando !== 'propio').map(u => u.instanciaId)),
    [partida.mesa.unidades, mueves]
  )

  return (
    <div className={styles.pantalla}>
      <header className={styles.barra}>
        <button className={styles.boton} onClick={onSalir} aria-label="Volver a Inicio">
          ←
        </button>
        <div className={styles.estado}>
          <span className={styles.ronda}>Ronda {juego.ronda}</span>
          <span className={tuTurno ? styles.turnoPropio : styles.turnoEnemigo}>
            {tuTurno ? 'Tu turno' : 'Turno de la IA'}
          </span>
          <span className={styles.fase}>{NOMBRE_FASE[juego.fase]}</span>
        </div>
        <span className={styles.puntos}>
          PM {juego.pm.propio} · PV {juego.pv.propio}–{juego.pv.oponente}
        </span>
        <span className={styles.espacio} />
        <button className={styles.boton} disabled={!puedeDeshacer} onClick={() => despachar({ tipo: 'deshacer' })}>
          Deshacer
        </button>
        <button className={styles.boton} onClick={() => setEncuadrar(n => n + 1)}>
          Mesa
        </button>
        <button className={styles.siguiente} onClick={() => despachar({ tipo: 'siguienteFase' })}>
          Siguiente fase
        </button>
      </header>

      {!tuTurno && (
        <div className={styles.avisoIA}>
          El turno de la IA, acción por acción, llega en la etapa 3. Por ahora, pasa sus fases.
        </div>
      )}

      <div className={styles.mapa}>
        <MapaJuego
          unidades={partida.mesa.unidades}
          layout={partida.mesa}
          rolPropio={partida.preparacion.mision?.rolPropio ?? 'defensor'}
          asiento="abajo"
          girarSegunLado
          estiloFicha="icono"
          rejilla="arrastre"
          mostrarZonaToque={false}
          iman
          ajusteFino
          radioToquePx={radioToquePx}
          seleccionada={seleccionada}
          destacar={null}
          encuadrarSenal={encuadrar}
          bloqueadas={bloqueadas}
          mostrarControl
          mostrarHeridas
          onSeleccionar={setSeleccionada}
          onMover={(id, pos) =>
            despachar({ tipo: 'moverUnidad', instanciaId: id, pos, estado: { accion: 'movio' } })
          }
          onEscala={() => {}}
        />
      </div>
    </div>
  )
}
