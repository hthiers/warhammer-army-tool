import { useState } from 'react'
import type { DoctrinaId } from '../data/spacemarines/reglasFaccion'
import { DOCTRINAS_COMBATE } from '../data/spacemarines/reglasFaccion'
import base from './DialogoMarcador.module.css'
import styles from './DialogoDoctrina.module.css'

interface Opcion {
  id: string
  nombre: string
}

interface Props {
  /** Todavía puede elegir la del ejército en esta fase. */
  ejercito: boolean
  usadas: string[]
  /** Unidades con Capitán que aún no eligen la suya. */
  capitanes: Opcion[]
  /** Unidades con Teniente: pueden copiar la del Capitán. */
  tenientes: Opcion[]
  onElegir: (id: DoctrinaId, para?: string[]) => void
  onCerrar: () => void
}

/** La del ejército, una vez por batalla cada una; o la de Visión estratégica, sin límite. */
export function DialogoDoctrina({ ejercito, usadas, capitanes, tenientes, onElegir, onCerrar }: Props) {
  const [para, setPara] = useState<string | null>(ejercito ? null : (capitanes[0]?.id ?? null))
  const [copian, setCopian] = useState(true)
  const copias = tenientes.filter(t => t.id !== para)
  const destinos = [...(ejercito ? [{ id: null, nombre: 'Todo el ejército' }] : []), ...capitanes]

  return (
    <div className={base.fondo} onPointerDown={e => e.target === e.currentTarget && onCerrar()}>
      <div className={base.caja} role="dialog" aria-modal="true" aria-label="Doctrina de combate">
        <h2 className={base.titulo}>Doctrina de combate</h2>
        {capitanes.length > 0 && (
          <div className={styles.destinos}>
            {destinos.map(d => (
              <button
                key={d.id ?? 'ejercito'}
                className={d.id === para ? styles.destinoActivo : styles.destino}
                aria-pressed={d.id === para}
                onClick={() => setPara(d.id)}
              >
                {d.nombre}
              </button>
            ))}
          </div>
        )}
        <p className={styles.texto}>
          {para
            ? 'Visión estratégica: solo para esta unidad, hasta tu próxima fase de mando. No gasta la de tu ejército y reemplaza a la que tenga activa.'
            : 'Dura hasta tu próxima fase de mando. Cada una se usa una vez por batalla.'}
        </p>
        {para && copias.length > 0 && (
          <label className={styles.copia}>
            <input type="checkbox" checked={copian} onChange={e => setCopian(e.target.checked)} />
            También para {copias.map(c => c.nombre).join(' y ')} (Comandante de semicompañía)
          </label>
        )}
        {DOCTRINAS_COMBATE.map(d => {
          const gastada = !para && usadas.includes(d.id)
          return (
            <button
              key={d.id}
              className={styles.opcion}
              disabled={gastada}
              onClick={() => onElegir(d.id, para ? [para, ...(copian ? copias.map(c => c.id) : [])] : undefined)}
            >
              <strong>{d.nombre}</strong>
              {gastada ? 'Ya la usaste en esta batalla.' : d.efecto}
            </button>
          )
        })}
        <button className={base.cerrar} onClick={onCerrar}>
          Ahora no
        </button>
      </div>
    </div>
  )
}
