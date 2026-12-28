import { useMemo } from 'react'
import type { Lado, UnidadEnMesa } from '../types/tablero'
import { IconoTipo, NOMBRE_TIPO, TRAZO_ESTRELLA, calcularEtiquetas } from '../mapa/fichas'
import { Icono, TRAZOS } from '../mapa/Icono'
import styles from './Leyenda.module.css'

interface Props {
  unidades: UnidadEnMesa[]
  seleccionada: string | null
  onElegir: (id: string) => void
  onCerrar: () => void
}

/** Lista de fichas por bando: tocar una la selecciona y la hace destellar. */
export function Leyenda({ unidades, seleccionada, onElegir, onCerrar }: Props) {
  const etiquetas = useMemo(() => calcularEtiquetas(unidades), [unidades])
  const vivas = unidades.filter(u => !u.marcas.includes('destruida'))
  const tipos = [...new Set(vivas.map(u => etiquetas.get(u.instanciaId)!.tipo))]
  const hayPersonajes = vivas.some(u => etiquetas.get(u.instanciaId)!.personaje)
  const estrella = (
    <svg className={styles.estrella} viewBox="0 0 24 24" aria-hidden>
      <path d={TRAZO_ESTRELLA} />
    </svg>
  )

  const grupo = (titulo: string, bando: Lado) => {
    const lista = vivas.filter(u => u.bando === bando)
    if (lista.length === 0) return null
    return (
      <section>
        <h3 className={styles.titulo}>{titulo}</h3>
        {lista.map(u => {
          const et = etiquetas.get(u.instanciaId)!
          return (
            <button
              key={u.instanciaId}
              className={u.instanciaId === seleccionada ? styles.filaSel : styles.fila}
              onClick={() => onElegir(u.instanciaId)}
            >
              <span className={bando === 'propio' ? styles.fichaPropia : styles.fichaEnemiga}>
                <IconoTipo tipo={et.tipo} tam={18} color="#fff" />
              </span>
              <span className={styles.iniciales}>{et.ini}</span>
              <span className={styles.nombre}>
                {et.completo}
                {u.marcas.includes('en_reserva') && ' (en reservas)'}
                {et.personaje && estrella}
              </span>
              <span className={styles.minis}>{u.miniaturas}</span>
            </button>
          )
        })}
      </section>
    )
  }

  return (
    <div className={styles.leyenda}>
      <div className={styles.cabecera}>
        <strong>Leyenda</strong>
        <button className={styles.cerrar} onClick={onCerrar} aria-label="Cerrar leyenda">
          <Icono d={TRAZOS.cerrar} />
        </button>
      </div>
      {grupo('Tus unidades', 'propio')}
      {grupo('Unidades de la IA', 'oponente')}
      <section className={styles.simbolos}>
        {tipos.map(t => (
          <span key={t} className={styles.simbolo}>
            <IconoTipo tipo={t} tam={16} />
            {NOMBRE_TIPO[t]}
          </span>
        ))}
        {hayPersonajes && <span className={styles.simbolo}>{estrella} Personaje</span>}
      </section>
      <section className={styles.objetivos}>
        <h3 className={styles.titulo}>Números en los objetivos</h3>
        <p>
          <strong className={styles.ocPropio}>5</strong> – <strong className={styles.ocEnemigo}>10</strong>: el OC que suman
          tus miniaturas y las de la IA dentro del área. Controla quien tiene más; empatados, nadie. No son puntos de victoria.
        </p>
      </section>
    </div>
  )
}
