import { useEffect } from 'react'
import type { Lado, Rol } from '../types/tablero'
import type { PosturaId } from '../types/misiones'
import type { MisionPartida, Partida } from '../partida/tipos'
import { POSTURAS, POSTURAS_MAP, MATRIZ_DISPOSICION } from '../data/misiones/disposicionFuerza'
import { MISIONES_PRIMARIAS_MAP } from '../data/misiones/primarias'
import { DISENOS, obtenerNumeroLayout } from '../data/misiones/layouts'
import type { DisenoId } from '../data/misiones/layouts'
import { obtenerLayoutMesa, ZONAS_GENERICAS } from '../data/tablero/layouts'
import { OBJETIVOS_GENERICOS } from '../data/tablero/estadoTablero'
import styles from './PasoMision.module.css'

// ─── Paso «Misión» ───────────────────────────────────────────────────────────
//
// Disposiciones de la fuerza de ambos bandos (de ahí salen las misiones primarias y
// el layout), diseño de mesa, roles y quién empieza. Cada cambio se fija al tiro
// en la partida, sin botón de confirmar: los valores por defecto ya son una misión
// válida. La mesa toma zonas, objetivos y terreno del layout; si ese layout aún no
// está cargado, usa zonas y objetivos genéricos sin terreno, y lo avisa.

function nombrePrimaria(tu: PosturaId, rival: PosturaId): string {
  const id = MATRIZ_DISPOSICION[tu][rival]
  return MISIONES_PRIMARIAS_MAP[id]?.nombreEs ?? id
}

function postura(id: PosturaId) {
  return POSTURAS_MAP[id]
}

interface Props {
  elegida: MisionPartida | null
  onFijar: (mision: MisionPartida, mesa: Partial<Partida['mesa']>) => void
}

const INICIAL: MisionPartida = {
  posturaPropia: 'hold',
  posturaOponente: 'hold',
  diseno: 'a',
  rolPropio: 'defensor',
  primero: 'propio',
}

function mesaDe(m: MisionPartida): Partial<Partida['mesa']> {
  const layout = obtenerLayoutMesa(m.posturaPropia, m.posturaOponente, m.diseno)
  return layout
    ? { zonas: layout.zonas, objetivos: layout.objetivos, piezas: layout.piezas }
    : { zonas: ZONAS_GENERICAS, objetivos: OBJETIVOS_GENERICOS, piezas: [] }
}

export function PasoMision({ elegida, onFijar }: Props) {
  const m = elegida ?? INICIAL

  // Al entrar por primera vez, los valores por defecto quedan fijados.
  useEffect(() => {
    if (!elegida) onFijar(INICIAL, mesaDe(INICIAL))
  }, [elegida, onFijar])

  const cambiar = (parcial: Partial<MisionPartida>) => {
    const nueva = { ...m, ...parcial }
    onFijar(nueva, mesaDe(nueva))
  }

  const layout = obtenerLayoutMesa(m.posturaPropia, m.posturaOponente, m.diseno)
  const numero = obtenerNumeroLayout(m.posturaPropia, m.posturaOponente)

  return (
    <div className={styles.paso}>
      <section className={styles.seccion}>
        <h3 className={styles.subtitulo}>Tu disposición de la fuerza</h3>
        <Posturas valor={m.posturaPropia} onCambiar={p => cambiar({ posturaPropia: p })} />
      </section>

      <section className={styles.seccion}>
        <h3 className={styles.subtitulo}>Disposición de la IA</h3>
        <Posturas valor={m.posturaOponente} onCambiar={p => cambiar({ posturaOponente: p })} />
        <button
          className={styles.azar}
          onClick={() => cambiar({ posturaOponente: POSTURAS[Math.floor(Math.random() * POSTURAS.length)].id })}
        >
          Que la elija la IA al azar
        </button>
      </section>

      <div className={styles.primarias}>
        <div>
          <span className={styles.etiquetaPrimaria}>Tu misión primaria</span>
          <span className={styles.nombrePrimaria}>{nombrePrimaria(m.posturaPropia, m.posturaOponente)}</span>
          <span className={styles.mazo}>{postura(m.posturaPropia).nombreEs}</span>
        </div>
        <div>
          <span className={styles.etiquetaPrimaria}>La de la IA</span>
          <span className={styles.nombrePrimaria}>{nombrePrimaria(m.posturaOponente, m.posturaPropia)}</span>
          <span className={styles.mazo}>{postura(m.posturaOponente).nombreEs}</span>
        </div>
      </div>

      <section className={styles.seccion}>
        <h3 className={styles.subtitulo}>Mesa · layout {numero}</h3>
        <div className={styles.fichas}>
          {DISENOS.map((d: DisenoId) => (
            <button key={d} className={m.diseno === d ? styles.chipActivo : styles.chip} onClick={() => cambiar({ diseno: d })}>
              Diseño {d.toUpperCase()}
            </button>
          ))}
        </div>
        {!layout && (
          <p className={styles.aviso}>
            El terreno de este layout aún no está cargado: la mesa usa zonas de 12" y objetivos genéricos, sin
            terreno. Puedes jugar igual y mover los objetivos en el despliegue.
          </p>
        )}
      </section>

      <section className={styles.dosColumnas}>
        <div className={styles.seccion}>
          <h3 className={styles.subtitulo}>Tu rol</h3>
          <Opciones<Rol>
            valor={m.rolPropio}
            opciones={[
              ['atacante', 'Atacante'],
              ['defensor', 'Defensor'],
            ]}
            onCambiar={v => cambiar({ rolPropio: v })}
          />
        </div>
        <div className={styles.seccion}>
          <h3 className={styles.subtitulo}>Juega primero</h3>
          <Opciones<Lado>
            valor={m.primero}
            opciones={[
              ['propio', 'Tú'],
              ['oponente', 'La IA'],
            ]}
            onCambiar={v => cambiar({ primero: v })}
          />
        </div>
      </section>
    </div>
  )
}

function Posturas({ valor, onCambiar }: { valor: PosturaId; onCambiar: (p: PosturaId) => void }) {
  return (
    <div className={styles.fichas}>
      {POSTURAS.map(p => (
        <button key={p.id} className={valor === p.id ? styles.chipActivo : styles.chip} onClick={() => onCambiar(p.id)}>
          <span className={styles.marca} style={{ background: p.color }} />
          {p.nombreEs}
        </button>
      ))}
    </div>
  )
}

function Opciones<T extends string>(props: { valor: T; opciones: [T, string][]; onCambiar: (v: T) => void }) {
  return (
    <div className={styles.fichas}>
      {props.opciones.map(([v, texto]) => (
        <button key={v} className={props.valor === v ? styles.chipActivo : styles.chip} onClick={() => props.onCambiar(v)}>
          {texto}
        </button>
      ))}
    </div>
  )
}
