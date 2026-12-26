import type { UnidadEnMesa } from '../types/tablero'
import { conPerdidas } from '../engine/ataque'
import { heridasTotales } from '../engine/heridas'
import { resolverUnidad } from '../engine/informe'
import styles from './PanelAtaque.module.css'

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function resumenHeridas(blanco: UnidadEnMesa, perdidas: number): string {
  const perfil = resolverUnidad(blanco)!
  const despues = conPerdidas(blanco, perfil.stats.HER, perdidas)
  const que =
    perdidas === 0
      ? 'sin heridas'
      : despues.miniaturas === 0
        ? 'destruida'
        : `${plural(perdidas, 'herida', 'heridas')}, ${plural(blanco.miniaturas - despues.miniaturas, 'baja', 'bajas')}`
  return `${perfil.nombre}: ${que}`
}

/** Heridas y bajas en grande, con botones para corregirlas. */
export function ResultadoHeridas(props: { blanco: UnidadEnMesa; perdidas: number; onCambiar: (n: number) => void }) {
  const { blanco, perdidas, onCambiar } = props
  const her = resolverUnidad(blanco)!.stats.HER
  const total = heridasTotales(blanco, her)
  const despues = conPerdidas(blanco, her, perdidas)
  const bajas = blanco.miniaturas - despues.miniaturas
  const restan = despues.heridasRestantes ?? her
  const corregir = (n: number) => onCambiar(Math.min(total, Math.max(0, perdidas + n)))
  return (
    <>
      <div className={styles.resultado}>
        <div className={styles.cifra}>
          <strong>{perdidas}</strong>
          {perdidas === 1 ? 'herida' : 'heridas'}
        </div>
        <div className={styles.cifra}>
          <strong>{bajas}</strong>
          {bajas === 1 ? 'baja' : 'bajas'}
        </div>
        <div className={styles.queda}>
          {despues.miniaturas === 0
            ? 'Destruida: retira la unidad de la mesa.'
            : `Quedan ${plural(despues.miniaturas, 'mini', 'minis')}${her > 1 && restan < her ? `, una con ${plural(restan, 'herida', 'heridas')}` : ''}.`}
        </div>
      </div>
      <div className={styles.fila}>
        <button className={styles.boton} onClick={() => corregir(-1)} disabled={perdidas === 0}>
          −1 herida
        </button>
        <button className={styles.boton} onClick={() => corregir(1)} disabled={perdidas >= total}>
          +1 herida
        </button>
        {her > 1 && (
          <button className={styles.boton} onClick={() => corregir(restan)} disabled={perdidas >= total}>
            +1 baja
          </button>
        )}
      </div>
    </>
  )
}
