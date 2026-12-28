import type { Terreno, UnidadEnMesa } from '../types/tablero'
import { estaOculta, laVe } from '../engine/ataque'
import { distancia } from '../engine/geometria'
import { componentesDe } from '../engine/adjuntas'
import { aplicarDano, hayHerida, heridasDeLaHerida, heridasMaximas, heridasTotales } from '../engine/heridas'
import { resolverUnidad } from '../engine/informe'
import { estaViva } from '../partida/fases'
import styles from './PanelUnidad.module.css'

interface Props {
  unidad: UnidadEnMesa
  unidades: UnidadEnMesa[]
  /** Lo que hace falta para saber quién ve a quién. */
  vista: { terreno: Terreno[]; reveladas?: string[] }
  /** Qué puede hacer ahora o qué hizo. */
  ayuda: string | null
  /** Contra el borde de arriba en vez del de abajo. */
  arriba: boolean
  onCambiar: (u: UnidadEnMesa) => void
  onVerFicha: () => void
}

const NOMBRE_MARCA: Partial<Record<UnidadEnMesa['marcas'][number], string>> = {
  avanzada: 'Avanzó',
  retrocedida: 'Retrocedió',
  ha_disparado: 'Disparó',
  ha_cargado: 'Cargó',
  acobardada: 'Acobardada',
}

/** Ficha breve de la unidad tocada, sobre el mapa. */
export function PanelUnidad({ unidad, unidades, vista, ayuda, arriba, onCambiar, onVerFicha }: Props) {
  const perfil = resolverUnidad(unidad)
  if (!perfil) return null
  const { stats } = perfil
  const cercanas = unidades
    .filter(u => u.bando !== unidad.bando && estaViva(u))
    .map(u => ({ u, d: distancia(unidad, u), ldv: laVe(unidad, u, vista) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)

  const danar = (n: number) => {
    const r = aplicarDano(unidad, stats.HER, n)
    onCambiar({
      ...unidad,
      ...r,
      marcas: r.miniaturas === 0 ? [...unidad.marcas, 'destruida'] : unidad.marcas,
    })
  }
  const total = heridasTotales(unidad, stats.HER)
  const enHerida = heridasDeLaHerida(unidad, stats.HER)
  const marcas = unidad.marcas.flatMap(m => NOMBRE_MARCA[m] ?? [])

  return (
    <aside className={arriba ? styles.panelArriba : styles.panel}>
      <div className={styles.cabecera}>
        <span className={unidad.bando === 'propio' ? styles.puntoPropio : styles.puntoEnemigo} />
        <h2 className={styles.nombre}>{perfil.nombre}</h2>
        {estaOculta(unidad, vista) && <span className={styles.marca}>Oculta a más de 15"</span>}
        {marcas.map(m => (
          <span key={m} className={styles.marca}>
            {m}
          </span>
        ))}
        <button className={styles.verFicha} onClick={onVerFicha}>
          Ver ficha
        </button>
      </div>
      {ayuda && <p className={styles.ayuda}>{ayuda}</p>}

      <div className={styles.cuerpo}>
        <div className={styles.stats}>
          {(['MOV', 'RES', 'SALV', 'INV', 'LID', 'OC'] as const).map(k => (
            <span key={k} className={styles.stat}>
              <span>{k}</span>
              <strong>{k === 'OC' && unidad.marcas.includes('acobardada') ? '-' : stats[k]}</strong>
            </span>
          ))}
        </div>
        <ul className={styles.cercanas}>
          {cercanas.map(c => (
            <li key={c.u.instanciaId}>
              <span>{resolverUnidad(c.u)?.nombre}</span>
              <span className={c.ldv ? styles.ve : styles.noVe}>
                {c.d}" {c.ldv ? '· la ve' : '· no la ve'}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.heridas}>
        <span className={styles.vida}>
          <strong>{total}</strong> de {heridasMaximas(unidad, stats.HER)} heridas
          {unidad.miniaturas > 1 || (unidad.miniaturasIniciales ?? 1) > 1 ? ` · ${unidad.miniaturas} minis` : ''}
          {unidad.adjuntos &&
            componentesDe(unidad)
              .slice(1)
              .map(c => (
                <small key={c.perfil.id} className={styles.adjunto}>
                  {c.perfil.nombre}: {c.miniaturas > 0 ? `${c.restan} de ${c.perfil.stats.HER}` : 'eliminado'}
                </small>
              ))}
        </span>
        <button className={styles.boton} onClick={() => danar(1)}>
          −1 herida
        </button>
        {unidad.miniaturas > 1 && (
          <button className={styles.boton} onClick={() => danar(enHerida)}>
            −1 mini
          </button>
        )}
        <button className={styles.boton} onClick={() => danar(-1)} disabled={!hayHerida(unidad, stats.HER)}>
          +1
        </button>
      </div>
    </aside>
  )
}
