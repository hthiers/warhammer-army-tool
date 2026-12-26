import { useEffect, useMemo, useState } from 'react'
import type { Partida } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import { desplegarTodo, fueraDeZona } from '../partida/despliegue'
import { MapaJuego } from '../mapa/MapaJuego'
import { TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../mapa/dispositivos'
import styles from './PasoDespliegue.module.css'

// ─── Paso «Despliegue» ───────────────────────────────────────────────────────
//
// Al entrar, ambos ejércitos aparecen dentro de sus zonas. Arrastras las tuyas a
// donde las pusiste en la mesa real; las de la IA quedan fijas (su propuesta).

interface Props {
  partida: Partida
  despachar: (a: AccionEstado) => void
}

export function PasoDespliegue({ partida, despachar }: Props) {
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [encuadrar, setEncuadrar] = useState(0)
  const radioToquePx = useMemo(() => (TOQUE_MIN_MM * pxPorMm(cargarDispositivo())) / 2, [])

  const vacia = partida.mesa.unidades.length === 0
  useEffect(() => {
    if (!vacia) return
    const unidades = desplegarTodo(partida)
    // Sin ejércitos no hay nada que colocar; despachar igual volvería a disparar
    // este efecto en un ciclo.
    if (unidades.length > 0) despachar({ tipo: 'colocarUnidades', unidades })
  }, [vacia, partida, despachar])

  const enemigas = useMemo(
    () => new Set(partida.mesa.unidades.filter(u => u.bando === 'oponente').map(u => u.instanciaId)),
    [partida.mesa.unidades]
  )
  const fuera = fueraDeZona(partida)

  return (
    <div className={styles.paso}>
      <div className={styles.barra}>
        <span className={fuera.length > 0 ? styles.aviso : styles.ok}>
          {fuera.length > 0
            ? `${fuera.length} ${fuera.length === 1 ? 'unidad tuya está' : 'unidades tuyas están'} fuera de tu zona`
            : 'Todas tus unidades están en tu zona'}
        </span>
        <span className={styles.espacio} />
        <button className={styles.boton} onClick={() => setEncuadrar(n => n + 1)}>
          Ver mesa entera
        </button>
        <button
          className={styles.boton}
          onClick={() => despachar({ tipo: 'colocarUnidades', unidades: desplegarTodo(partida) })}
        >
          Recolocar todo
        </button>
      </div>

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
          iman={false}
          ajusteFino={false}
          libre
          radioToquePx={radioToquePx}
          seleccionada={seleccionada}
          destacar={null}
          encuadrarSenal={encuadrar}
          bloqueadas={enemigas}
          onSeleccionar={setSeleccionada}
          onMover={(id, pos) => despachar({ tipo: 'moverUnidad', instanciaId: id, pos })}
          onEscala={() => {}}
        />
      </div>
    </div>
  )
}
