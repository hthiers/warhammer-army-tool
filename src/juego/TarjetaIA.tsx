import { useState } from 'react'
import type { UnidadEnMesa } from '../types/tablero'
import { distanciaEntrePuntos } from '../engine/geometria'
import { resolverUnidad } from '../engine/informe'
import type { AccionIA } from '../partida/oponente'
import { ChipEstratagema } from './ChipEstratagema'
import panel from './PanelAtaque.module.css'
import styles from './TarjetaIA.module.css'

interface Props {
  accion: AccionIA
  unidad: UnidadEnMesa
  /** Contra el borde de arriba, si la ficha está en la mitad de abajo. */
  arriba: boolean
  ajustando: boolean
  onAjustar: (si: boolean) => void
  onHecho: () => void
}

/** Una acción de la IA: qué hace y hacia dónde (la flecha va en el mapa). Patrón de P3. */
export function TarjetaIA({ accion, unidad, arriba, ajustando, onAjustar, onHecho }: Props) {
  const [porque, setPorque] = useState(false)
  const nombre = resolverUnidad(unidad)?.nombre
  const lugar = arriba ? styles.arriba : styles.abajo

  if (ajustando) {
    return (
      <div className={`${styles.tarjeta} ${lugar}`}>
        <span>
          Arrastra <strong>{nombre}</strong> a donde quedó en la mesa y confirma.
        </span>
        <button className={panel.boton} onClick={() => onAjustar(false)}>
          Volver a la propuesta
        </button>
      </div>
    )
  }

  const d = accion.hasta && accion.tipo !== 'llegar' ? Math.round(distanciaEntrePuntos(unidad.pos, accion.hasta) * 2) / 2 : null
  return (
    <div className={`${styles.tarjeta} ${lugar}`} role="group" aria-label="Acción de la IA">
      <span className={styles.quien}>{nombre}</span>
      {accion.estratagema && <ChipEstratagema e={accion.estratagema} />}
      <strong className={styles.texto}>
        {accion.texto}
        {d !== null && ` · ${String(d).replace('.', ',')}"`}
      </strong>
      {porque && <p className={styles.porque}>{accion.porque}</p>}
      <div className={panel.fila}>
        <button className={panel.boton} onClick={() => setPorque(v => !v)}>
          {porque ? 'Ocultar' : '¿Por qué?'}
        </button>
        {accion.hasta && (
          <button className={panel.boton} onClick={() => onAjustar(true)}>
            No cabe, lo ajusto
          </button>
        )}
        <button className={panel.principal} onClick={onHecho}>
          Hecho
        </button>
      </div>
    </div>
  )
}
