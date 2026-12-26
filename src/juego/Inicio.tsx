import { useState } from 'react'
import type { Partida, PasoPreparar } from '../partida/tipos'
import { FACCIONES_MAP } from '../data/facciones'
import { Dialogo } from './Dialogo'
import styles from './Inicio.module.css'

// ─── Inicio ──────────────────────────────────────────────────────────────────
//
// Lo primero al abrir la app: continuar la partida guardada o empezar otra. Nada
// más, para que el camino a la mesa sea de un toque.

const NOMBRE_PASO: Record<PasoPreparar, string> = {
  ejercito: 'tu ejército',
  enemigo: 'el enemigo',
  mision: 'la misión',
  despliegue: 'el despliegue',
}

const NOMBRE_FASE: Record<string, string> = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
  final: 'Final',
}

function nombreFaccion(id: string | undefined): string | null {
  return id ? FACCIONES_MAP[id]?.nombre ?? id : null
}

/** «hace 5 min», «hace 2 h», «el 12/12». */
function haceCuanto(iso: string, ahora = Date.now()): string {
  const min = Math.round((ahora - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = new Date(iso)
  return `el ${d.getDate()}/${d.getMonth() + 1}`
}

function Resumen({ partida }: { partida: Partida }) {
  const propia = nombreFaccion(partida.preparacion.ejercito?.faccionId)
  const enemiga = nombreFaccion(partida.preparacion.enemigo?.faccionId)
  const titulo =
    propia && enemiga ? `${propia} contra ${enemiga}` : propia ? `${propia} contra la IA` : 'Partida sin ejército aún'
  const estado =
    partida.etapa === 'preparando'
      ? `Preparando: falta ${NOMBRE_PASO[partida.preparacion.paso]}`
      : partida.etapa === 'jugando'
      ? `Ronda ${partida.juego.ronda} · ${partida.juego.turnoDe === 'propio' ? 'tu turno' : 'turno enemigo'} · ${
          NOMBRE_FASE[partida.juego.fase]
        }`
      : 'Terminada'
  return (
    <>
      <span className={styles.resumenTitulo}>{titulo}</span>
      <span className={styles.resumenEstado}>{estado}</span>
      <span className={styles.resumenFecha}>Guardada {haceCuanto(partida.actualizada)}</span>
    </>
  )
}

interface Props {
  partida: Partida | null
  onContinuar: () => void
  onNueva: () => void
}

export function Inicio({ partida, onContinuar, onNueva }: Props) {
  const [confirmando, setConfirmando] = useState(false)
  const enCurso = partida && partida.etapa !== 'terminada' ? partida : null

  return (
    <div className={styles.pantalla}>
      <main className={styles.columna}>
        <header className={styles.cabecera}>
          <h1 className={styles.titulo}>Warhammer 40.000</h1>
          <p className={styles.subtitulo}>Juega en la mesa contra la IA</p>
        </header>

        {enCurso && (
          <button className={styles.continuar} onClick={onContinuar}>
            <span className={styles.etiqueta}>Continuar partida</span>
            <Resumen partida={enCurso} />
          </button>
        )}

        <button
          className={enCurso ? styles.nuevaSecundaria : styles.nueva}
          onClick={() => (enCurso ? setConfirmando(true) : onNueva())}
        >
          Nueva partida
        </button>

        <footer className={styles.pie}>
          <a href="?clasico" className={styles.enlace}>
            Interfaz clásica
          </a>
        </footer>
      </main>

      {confirmando && (
        <Dialogo
          titulo="¿Empezar una partida nueva?"
          confirmar="Empezar nueva"
          peligroso
          onCancelar={() => setConfirmando(false)}
          onConfirmar={() => {
            setConfirmando(false)
            onNueva()
          }}
        >
          La partida en curso se pierde. Tus listas de ejército guardadas no se tocan.
        </Dialogo>
      )}
    </div>
  )
}
