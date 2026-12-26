import { useState } from 'react'
import type { PasoPreparar } from '../partida/tipos'
import type { ResumenPartida } from '../partida/sincronizacion'
import type { Conexion } from '../partida/usePartida'
import { FACCIONES_MAP } from '../data/facciones'
import { Dialogo } from './Dialogo'
import styles from './Inicio.module.css'

// ─── Inicio ──────────────────────────────────────────────────────────────────
//
// Lo primero al abrir la app: continuar la partida en curso, empezar otra o retomar
// una guardada en la base de datos, también desde otro dispositivo.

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

function Resumen({ partida }: { partida: ResumenPartida }) {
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

const TEXTO_CONEXION: Record<Conexion, string> = {
  conectando: 'Conectando con la base de datos…',
  conectado: 'Tus listas y partidas se guardan en la base de datos',
  'sin-conexion': 'Sin conexión con la base de datos: se guarda en este dispositivo y se sube al volver',
}

interface Props {
  partida: ResumenPartida | null
  /** Todas las partidas guardadas, incluida la en curso. */
  guardadas: ResumenPartida[]
  conexion: Conexion
  onContinuar: () => void
  onNueva: () => void
  onAbrir: (id: string) => Promise<boolean>
  onBorrar: (id: string) => void
}

export function Inicio({ partida, guardadas, conexion, onContinuar, onNueva, onAbrir, onBorrar }: Props) {
  const [borrando, setBorrando] = useState<ResumenPartida | null>(null)
  const [noAbrio, setNoAbrio] = useState(false)
  const enCurso = partida && partida.etapa !== 'terminada' ? partida : null
  const otras = guardadas.filter(p => p.id !== enCurso?.id)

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

        <button className={enCurso ? styles.nuevaSecundaria : styles.nueva} onClick={onNueva}>
          Nueva partida
        </button>

        {otras.length > 0 && (
          <section className={styles.otras}>
            <h2 className={styles.tituloOtras}>Otras partidas</h2>
            {noAbrio && (
              <p className={styles.error}>No se pudo abrir: esa partida está en la base de datos y no hay conexión.</p>
            )}
            {otras.map(p => (
              <div key={p.id} className={styles.otra}>
                <button className={styles.abrir} onClick={async () => setNoAbrio(!(await onAbrir(p.id)))}>
                  <Resumen partida={p} />
                </button>
                <button className={styles.borrar} onClick={() => setBorrando(p)}>
                  Borrar
                </button>
              </div>
            ))}
          </section>
        )}

        <footer className={styles.pie}>
          <p className={conexion === 'sin-conexion' ? styles.sinConexion : styles.conexion}>{TEXTO_CONEXION[conexion]}</p>
          <a href="?clasico" className={styles.enlace}>
            Interfaz clásica
          </a>
        </footer>
      </main>

      {borrando && (
        <Dialogo
          titulo="¿Borrar esta partida?"
          confirmar="Borrar"
          peligroso
          onCancelar={() => setBorrando(null)}
          onConfirmar={() => {
            onBorrar(borrando.id)
            setBorrando(null)
          }}
        >
          Se borra de todos tus dispositivos y no se puede recuperar. Tus listas de ejército no se tocan.
        </Dialogo>
      )}
    </div>
  )
}
