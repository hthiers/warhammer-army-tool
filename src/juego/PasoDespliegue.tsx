import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lado, UnidadEnMesa } from '../types/tablero'
import type { Partida } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import { desplegarTodo, fueraDeZona } from '../partida/despliegue'
import { enCampo } from '../engine/ataque'
import { resolverUnidad } from '../engine/informe'
import { motivoNoReserva, puntosEnReserva, reservasDe } from '../partida/reservas'
import { explicarPosicion, sugerirUbicaciones } from '../partida/sugerencia'
import { MapaJuego } from '../mapa/MapaJuego'
import { TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../mapa/dispositivos'
import styles from './PasoDespliegue.module.css'

// ─── Paso «Despliegue» ───────────────────────────────────────────────────────
//
// Al entrar, ambos ejércitos aparecen dentro de sus zonas. Arrastras las tuyas a
// donde las pusiste en la mesa real, o partes de las ubicaciones sugeridas; las de la
// IA quedan fijas, donde las propone el mismo método. Tocar una ficha explica qué
// ofrece su posición.

interface Props {
  partida: Partida
  puedeDeshacer: boolean
  despachar: (a: AccionEstado) => void
}

const nombreDe = (u: UnidadEnMesa) => resolverUnidad(u)?.nombre ?? u.unidadId

export function PasoDespliegue({ partida, puedeDeshacer, despachar }: Props) {
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [encuadrar, setEncuadrar] = useState(0)
  const radioToquePx = useMemo(() => (TOQUE_MIN_MM * pxPorMm(cargarDispositivo())) / 2, [])

  const vacia = partida.mesa.unidades.length === 0
  // Una sola vez por visita: StrictMode repite el efecto y dejaría un paso de deshacer
  // que no cambia nada.
  const desplegada = useRef(false)
  useEffect(() => {
    if (!vacia || desplegada.current) return
    const unidades = desplegarTodo(partida)
    // Sin ejércitos no hay nada que colocar; despachar igual volvería a disparar
    // este efecto en un ciclo.
    if (unidades.length === 0) return
    desplegada.current = true
    despachar({ tipo: 'colocarUnidades', unidades })
  }, [vacia, partida, despachar])

  const enemigas = useMemo(
    () => new Set(partida.mesa.unidades.filter(u => u.bando === 'oponente').map(u => u.instanciaId)),
    [partida.mesa.unidades]
  )
  const fuera = fueraDeZona(partida)
  const guardadas = [...reservasDe(partida, 'propio'), ...reservasDe(partida, 'oponente')]
  const { usados, maximo } = puntosEnReserva(partida, 'propio')
  const elegida = partida.mesa.unidades.find(u => u.instanciaId === seleccionada && u.bando === 'propio' && enCampo(u))
  const guardar = (u: UnidadEnMesa) => {
    const motivo = motivoNoReserva(partida, u)
    setAviso(motivo ?? `${nombreDe(u)} queda en reservas: llega desde la ronda 2, y si no ha llegado al terminar la 3, se pierde.`)
    if (motivo) return
    setSeleccionada(null)
    despachar({ tipo: 'reservar', instanciaId: u.instanciaId, si: true })
  }

  const explicacion = useMemo(() => {
    const u = partida.mesa.unidades.find(x => x.instanciaId === seleccionada)
    return u && enCampo(u) ? explicarPosicion(partida, u) : null
  }, [partida, seleccionada])

  // Resultado del último botón de ubicar; se va al tocar una ficha.
  const [aviso, setAviso] = useState<string | null>(null)
  const ubicar = (bando: Lado) => {
    const ia = bando === 'oponente'
    const suyas = partida.mesa.unidades.filter(u => u.bando === bando && enCampo(u))
    const sugeridas = sugerirUbicaciones(partida, bando, suyas)
    setSeleccionada(null)
    if (!sugeridas) {
      setAviso(
        ia
          ? 'La IA no encontró lugar para todas sus unidades en su zona: quedan donde estaban.'
          : 'No encontré lugar para todas tus unidades en la zona. Ubícalas a mano.'
      )
      return
    }
    const porId = new Map(sugeridas.map(u => [u.instanciaId, u]))
    const movidas = suyas.filter(u => {
      const { pos } = porId.get(u.instanciaId)!
      return pos.x !== u.pos.x || pos.y !== u.pos.y
    }).length
    // Si ya están ahí, no se gasta un paso de deshacer.
    if (movidas === 0) {
      setAviso(ia ? 'La IA ya está en sus mejores ubicaciones.' : 'Tus unidades ya están en las ubicaciones sugeridas.')
      return
    }
    setAviso(`${ia ? 'La IA ubicó sus unidades' : 'Tus unidades están en las ubicaciones sugeridas'}. Toca una ficha para ver por qué quedó ahí.`)
    despachar({ tipo: 'colocarUnidades', unidades: partida.mesa.unidades.map(u => porId.get(u.instanciaId) ?? u) })
  }

  return (
    <div className={styles.paso}>
      <div className={styles.barra}>
        <span className={fuera.length > 0 ? styles.aviso : styles.ok}>
          {fuera.length > 0
            ? `${fuera.length} ${fuera.length === 1 ? 'unidad tuya está' : 'unidades tuyas están'} fuera de tu zona`
            : 'Todas tus unidades están en tu zona'}
        </span>
        <span className={styles.espacio} />
        <button className={styles.principal} onClick={() => ubicar('propio')}>
          Ubicar mis unidades
        </button>
        <button className={styles.principalIA} onClick={() => ubicar('oponente')}>
          Ubicar unidades de la IA
        </button>
        <button className={styles.boton} disabled={!puedeDeshacer} onClick={() => { setAviso(null); despachar({ tipo: 'deshacer' }) }}>
          Deshacer
        </button>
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

      <div className={styles.barra}>
        <span>
          Reservas ({usados} de {maximo} pts):
        </span>
        {guardadas.map(u =>
          u.bando === 'propio' ? (
            <button
              key={u.instanciaId}
              className={styles.boton}
              onClick={() => {
                setAviso(`${nombreDe(u)} vuelve a la mesa. Revisa que no quede encima de otra.`)
                despachar({ tipo: 'reservar', instanciaId: u.instanciaId, si: false })
              }}
            >
              {nombreDe(u)} · volver a la mesa
            </button>
          ) : (
            <strong key={u.instanciaId} className={styles.aviso}>
              IA: {nombreDe(u)}
            </strong>
          )
        )}
        {elegida ? (
          <button className={styles.boton} onClick={() => guardar(elegida)}>
            Dejar {nombreDe(elegida)} en reservas
          </button>
        ) : (
          !guardadas.some(u => u.bando === 'propio') && <span>Toca una unidad tuya para dejarla en reservas.</span>
        )}
      </div>

      <div className={styles.explicacion} aria-live="polite">
        {aviso ? (
          aviso
        ) : explicacion ? (
          <>
            <strong>{explicacion.nombre}</strong> · {explicacion.busca}
            <br />
            Aquí: {explicacion.hechos.join(' · ')}
          </>
        ) : (
          'Toca una ficha, tuya o de la IA, para ver qué ofrece su posición.'
        )}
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
          onSeleccionar={id => {
            setAviso(null)
            setSeleccionada(id)
          }}
          onMover={(id, pos) => despachar({ tipo: 'moverUnidad', instanciaId: id, pos })}
          onEscala={() => {}}
        />
      </div>
    </div>
  )
}
