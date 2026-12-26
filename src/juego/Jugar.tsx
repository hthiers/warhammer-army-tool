import { useMemo, useState } from 'react'
import type { Fase, Punto, UnidadEnMesa } from '../types/tablero'
import type { EstadoUnidadFase, Partida } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import { GUIA_FASE, MARCA_DE_ACCION, aptitud, estaHecha, estaViva, trabadaCon } from '../partida/fases'
import { terrenoDePiezas } from '../data/tablero/footprints'
import { FUERA_DE_AMENAZA, distanciaEntrePuntos, movimiento } from '../engine/geometria'
import { resolverUnidad } from '../engine/informe'
import { MapaJuego } from '../mapa/MapaJuego'
import { Icono, TRAZOS } from '../mapa/Icono'
import { TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../mapa/dispositivos'
import { BotonPantallaCompleta } from './BotonPantallaCompleta'
import { DialogoMarcador } from './DialogoMarcador'
import { DialogoTirada } from './DialogoTirada'
import { Leyenda } from './Leyenda'
import { PanelUnidad } from './PanelUnidad'
import styles from './Jugar.module.css'

// ─── Jugar ───────────────────────────────────────────────────────────────────
//
// Tu turno guiado por fase, con el patrón validado en P2: arrastrar es mover, las
// demás acciones salen en abanico sobre la ficha, «faltan N» lleva a la siguiente y
// deshacer revierte la última. El turno de la IA (P3) y la resolución de ataques
// llegan después; mientras tanto, sus fichas se mueven a mano.

const NOMBRE_FASE: Record<Fase, string> = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
  final: 'Final',
}

interface Opcion {
  etiqueta: string
  hacer: () => void
}

interface Props {
  partida: Partida
  puedeDeshacer: boolean
  despachar: (a: AccionEstado) => void
  onSalir: () => void
}

const nombreDe = (u: UnidadEnMesa) => resolverUnidad(u)?.nombre ?? u.unidadId
const movBase = (u: UnidadEnMesa) => movimiento(resolverUnidad(u)?.stats.MOV ?? '0')

export function Jugar({ partida, puedeDeshacer, despachar, onSalir }: Props) {
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [destacar, setDestacar] = useState<{ id: string; n: number } | null>(null)
  const [encuadrar, setEncuadrar] = useState(0)
  const [leyenda, setLeyenda] = useState(false)
  const [marcador, setMarcador] = useState(false)
  const [tirada, setTirada] = useState<{ id: string; para: 'avanzar' | 'cargar' | 'liderazgo' } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const radioToquePx = useMemo(() => (TOQUE_MIN_MM * pxPorMm(cargarDispositivo())) / 2, [])

  const { juego } = partida
  const unidadTirada = partida.mesa.unidades.find(u => u.instanciaId === tirada?.id) ?? null
  const { fase, estadoFase } = juego
  const { unidades } = partida.mesa
  const tuTurno = juego.turnoDe === 'propio'
  const terreno = useMemo(() => terrenoDePiezas(partida.mesa.piezas), [partida.mesa.piezas])

  const aptitudes = useMemo(
    () =>
      new Map(
        unidades
          .filter(u => u.bando === 'propio' && estaViva(u))
          .map(u => [u.instanciaId, aptitud(u, fase, unidades, terreno)])
      ),
    [unidades, fase, terreno]
  )
  const pendientes = tuTurno
    ? unidades.filter(u => aptitudes.get(u.instanciaId)?.apta && !estaHecha(estadoFase[u.instanciaId]))
    : []
  const hechas = useMemo(
    () => new Set(Object.entries(estadoFase).filter(([, e]) => estaHecha(e)).map(([id]) => id)),
    [estadoFase]
  )

  /** Las que se pueden arrastrar ahora. */
  const arrastrable = (u: UnidadEnMesa): boolean => {
    if (!tuTurno) return u.bando === 'oponente' && (fase === 'movimiento' || fase === 'carga')
    if (u.bando !== 'propio' || hechas.has(u.instanciaId)) return false
    return fase === 'movimiento' || (fase === 'carga' && estadoFase[u.instanciaId]?.accion === 'carga')
  }
  const bloqueadas = new Set(unidades.filter(u => !arrastrable(u)).map(u => u.instanciaId))

  const unidadSel = unidades.find(u => u.instanciaId === seleccionada && estaViva(u)) ?? null

  function elegir(id: string | null) {
    setAviso(null)
    setSeleccionada(id)
  }

  function irA(id: string) {
    elegir(id)
    setDestacar(d => ({ id, n: (d?.n ?? 0) + 1 }))
  }

  function siguientePendiente() {
    if (pendientes.length === 0) return
    const i = pendientes.findIndex(u => u.instanciaId === seleccionada)
    irA(pendientes[(i + 1) % pendientes.length].instanciaId)
  }

  // ── Acciones ────────────────────────────────────────────────────────────────
  function marcar(id: string, estado: EstadoUnidadFase) {
    setAviso(null)
    despachar({ tipo: 'marcarEnFase', instanciaId: id, estado, marca: MARCA_DE_ACCION[estado.accion] })
  }

  function alcanceDeMovimiento(id: string): number {
    const u = unidades.find(x => x.instanciaId === id)
    if (!u) return 0
    const e = estadoFase[id]
    if (e?.accion === 'carga') return e.d6 ?? 0
    return movBase(u) + (e?.accion === 'avanza' ? e.d6 ?? 0 : 0)
  }

  function mover(id: string, pos: Punto) {
    const u = unidades.find(x => x.instanciaId === id)
    if (!u) return
    if (!tuTurno) {
      setAviso(null)
      despachar({ tipo: 'moverUnidad', instanciaId: id, pos })
      return
    }
    const e = estadoFase[id]
    const quedaTrabada = trabadaCon({ ...u, pos }, unidades).length > 0
    if (e?.accion === 'carga' && !quedaTrabada) {
      setAviso('La carga tiene que terminar a 2" o menos del enemigo. Si no alcanza, toca «No llega».')
      return
    }
    if (e?.accion !== 'carga' && quedaTrabada) {
      setAviso('Quedaría trabada: al mover tiene que terminar a más de 2" de todo enemigo.')
      return
    }
    const d = `${Math.round(distanciaEntrePuntos(u.pos, pos) * 10) / 10}"`.replace('.', ',')
    const estado: EstadoUnidadFase =
      e?.accion === 'carga'
        ? { accion: 'cargo', d6: e.d6, resumen: `Cargó ${d}` }
        : e?.accion === 'avanza'
          ? { accion: 'avanzo', d6: e.d6, resumen: `Avanzó ${d}` }
          : trabadaCon(u, unidades).length > 0
            ? { accion: 'retrocedio', resumen: `Retrocedió ${d}` }
            : { accion: 'movio', resumen: `Movió ${d}` }
    setAviso(null)
    despachar({ tipo: 'moverUnidad', instanciaId: id, pos, estado, marca: MARCA_DE_ACCION[estado.accion] })
  }

  function opcionesDe(u: UnidadEnMesa): Opcion[] {
    const id = u.instanciaId
    const e = estadoFase[id]
    if (!tuTurno || u.bando !== 'propio' || estaHecha(e) || !aptitudes.get(id)?.apta) return []
    switch (fase) {
      case 'mando':
        return [{ etiqueta: 'Tirar', hacer: () => setTirada({ id, para: 'liderazgo' }) }]
      case 'movimiento': {
        if (e?.accion === 'avanza') {
          return [{ etiqueta: 'Quieta', hacer: () => marcar(id, { accion: 'avanzo', d6: e.d6, resumen: 'Avanzó sin moverse' }) }]
        }
        const quieta = { etiqueta: 'Quieta', hacer: () => marcar(id, { accion: 'quieta', resumen: 'Se quedó quieta' }) }
        return trabadaCon(u, unidades).length > 0
          ? [quieta]
          : [{ etiqueta: 'Avanzar', hacer: () => setTirada({ id, para: 'avanzar' }) }, quieta]
      }
      case 'disparo':
        return [
          { etiqueta: 'Disparó', hacer: () => marcar(id, { accion: 'disparo', resumen: 'Disparó' }) },
          { etiqueta: 'Pasa', hacer: () => marcar(id, { accion: 'paso', resumen: 'No disparó' }) },
        ]
      case 'carga':
        return e?.accion === 'carga'
          ? [{ etiqueta: 'No llega', hacer: () => marcar(id, { accion: 'paso', resumen: 'Falló la carga' }) }]
          : [
              { etiqueta: 'Cargar', hacer: () => setTirada({ id, para: 'cargar' }) },
              { etiqueta: 'Pasa', hacer: () => marcar(id, { accion: 'paso', resumen: 'No cargó' }) },
            ]
      case 'combate':
        return [{ etiqueta: 'Combatió', hacer: () => marcar(id, { accion: 'combatio', resumen: 'Combatió' }) }]
      case 'final':
        return []
    }
  }

  /** Tirada de liderazgo: 2D6 igual o mayor que su L (01.06 y 01.07). */
  function acobardamiento(u: UnidadEnMesa, total: number) {
    const paso = total >= parseInt(resolverUnidad(u)?.stats.LID ?? '7', 10)
    despachar({
      tipo: 'marcarEnFase',
      instanciaId: u.instanciaId,
      estado: { accion: 'paso', resumen: `Sacó ${total}: ${paso ? 'no se acobarda' : 'queda acobardada. No controla objetivos ni puede recibir estratagemas'}` },
      marca: paso ? undefined : 'acobardada',
      quitar: paso ? 'acobardada' : undefined,
    })
  }

  function aplicarTirada(total: number) {
    if (!tirada || !unidadTirada) return
    if (tirada.para === 'liderazgo') acobardamiento(unidadTirada, total)
    else marcar(tirada.id, { accion: tirada.para === 'avanzar' ? 'avanza' : 'carga', d6: total })
    setTirada(null)
  }

  function siguienteFase() {
    elegir(null)
    despachar({ tipo: 'siguienteFase' })
  }

  // ── Textos ──────────────────────────────────────────────────────────────────
  const ayudaDe = (u: UnidadEnMesa): string | null => {
    if (!tuTurno || u.bando !== 'propio') return null
    const e = estadoFase[u.instanciaId]
    if (e?.accion === 'avanza') return `Avanza ${movBase(u)}" + ${e.d6} = ${alcanceDeMovimiento(u.instanciaId)}". Arrástrala.`
    if (e?.accion === 'carga') return `Sacó ${e.d6}: arrástrala hasta quedar a 2" o menos del enemigo.`
    if (e && estaHecha(e)) return `${e.resumen ?? 'Ya actuó'}. Para cambiarlo, deshaz.`
    return aptitudes.get(u.instanciaId)?.texto ?? null
  }
  const guia = tuTurno
    ? GUIA_FASE[fase][pendientes.length > 0 ? 'tuya' : 'vacia']
    : fase === 'movimiento' || fase === 'carga'
      ? 'Por ahora, arrastra tú las fichas de la IA. Su turno guiado es lo próximo.'
      : 'Por ahora, resuelve tú esta fase de la IA y sigue.'

  const vivas = unidades.filter(estaViva)

  return (
    <div className={styles.pantalla}>
      <header className={styles.barra}>
        <button className={styles.boton} onClick={onSalir} aria-label="Volver a Inicio">
          <Icono d={TRAZOS.volver} />
        </button>
        <div className={styles.estado}>
          <span className={styles.ronda}>
            Ronda {juego.ronda} ·{' '}
            <strong className={tuTurno ? styles.turnoPropio : styles.turnoEnemigo}>{tuTurno ? 'Tu turno' : 'Turno IA'}</strong>
          </span>
          <span className={styles.fase}>{NOMBRE_FASE[fase]}</span>
        </div>
        <button className={styles.puntos} onClick={() => setMarcador(true)} aria-label="Marcador">
          <span>
            PV {juego.pv.propio}–{juego.pv.oponente}
          </span>
          <span>PM {juego.pm.propio}</span>
        </button>
        <span className={styles.espacio} />
        <button
          className={styles.boton}
          disabled={!puedeDeshacer}
          onClick={() => {
            setAviso(null)
            despachar({ tipo: 'deshacer' })
          }}
          aria-label="Deshacer"
        >
          <Icono d={TRAZOS.deshacer} />
        </button>
        <button className={styles.boton} onClick={() => setLeyenda(v => !v)} aria-label="Leyenda" aria-expanded={leyenda}>
          <Icono d={TRAZOS.leyenda} />
        </button>
        <button className={styles.boton} onClick={() => setEncuadrar(n => n + 1)} aria-label="Ver mesa entera">
          <Icono d={TRAZOS.encuadrar} />
        </button>
        <BotonPantallaCompleta className={styles.boton} />
      </header>

      <div className={styles.guia}>
        {pendientes.length > 0 && (
          <button className={styles.contador} onClick={siguientePendiente} aria-label="Ir a la siguiente unidad pendiente">
            {pendientes.length === 1 ? 'falta 1' : `faltan ${pendientes.length}`}
          </button>
        )}
        <span className={aviso ? styles.aviso : styles.texto} aria-live="polite">
          {aviso ?? guia}
        </span>
        <button className={styles.siguiente} onClick={siguienteFase}>
          {fase === 'final' ? 'Pasar el turno' : 'Siguiente fase'}
        </button>
      </div>

      <div className={styles.mapa}>
        <MapaJuego
          unidades={unidades}
          layout={partida.mesa}
          rolPropio={partida.preparacion.mision?.rolPropio ?? 'defensor'}
          asiento="abajo"
          girarSegunLado
          estiloFicha="icono"
          rejilla="arrastre"
          mostrarZonaToque={false}
          iman
          // Al cargar hay que pegarse; al mover, quedar justo fuera de la amenaza.
          distanciaIman={fase === 'carga' ? 1 : FUERA_DE_AMENAZA}
          ajusteFino
          radioToquePx={radioToquePx}
          seleccionada={seleccionada}
          destacar={destacar}
          encuadrarSenal={encuadrar}
          bloqueadas={bloqueadas}
          atenuadas={hechas}
          movimientoDe={alcanceDeMovimiento}
          // El mapa no dibuja esto mientras arrastras ni con un movimiento por confirmar.
          sobreSeleccion={({ centro, radioPx, ancho, alto }) =>
            unidadSel && !leyenda ? (
              <>
                <Radial opciones={opcionesDe(unidadSel)} centro={centro} radioPx={radioPx} ancho={ancho} />
                <PanelUnidad
                  unidad={unidadSel}
                  unidades={vivas}
                  terreno={terreno}
                  ayuda={ayudaDe(unidadSel)}
                  // En la mitad contraria a la ficha, para no taparla.
                  arriba={centro.y > alto / 2}
                  onCambiar={u => despachar({ tipo: 'actualizarUnidad', unidad: u })}
                />
              </>
            ) : null
          }
          mostrarControl
          mostrarHeridas
          onSeleccionar={elegir}
          onMover={mover}
          onEscala={() => {}}
        />
        {leyenda && (
          <Leyenda
            unidades={unidades}
            seleccionada={seleccionada}
            onElegir={id => {
              irA(id)
              setLeyenda(false)
            }}
            onCerrar={() => setLeyenda(false)}
          />
        )}
      </div>

      {tirada && unidadTirada && (
        <DialogoTirada
          titulo={`${{ avanzar: 'Avanzar', cargar: 'Cargar', liderazgo: 'Acobardamiento' }[tirada.para]} · ${nombreDe(unidadTirada)}`}
          texto={
            tirada.para === 'liderazgo'
              ? `Tira 2D6: con ${resolverUnidad(unidadTirada)?.stats.LID} la supera. Si falla, queda acobardada: no controla objetivos, no puede recibir estratagemas ni iniciar acciones.`
              : tirada.para === 'avanzar'
              ? `Tira 1D6 y súmalo a su movimiento de ${movBase(unidadTirada)}". Este turno no podrá cargar, y solo disparará con armas de Asalto.`
              : 'Tira 2D6: es la distancia máxima de la carga, y tiene que terminar a 2" o menos del enemigo.'
          }
          dados={tirada.para === 'avanzar' ? 1 : 2}
          onResultado={aplicarTirada}
          onCancelar={() => setTirada(null)}
        />
      )}
      {marcador && <DialogoMarcador juego={juego} despachar={despachar} onCerrar={() => setMarcador(false)} />}
    </div>
  )
}

/** Botones en abanico sobre la ficha; si no caben arriba, van abajo. */
function Radial(props: { opciones: Opcion[]; centro: Punto; radioPx: number; ancho: number }) {
  const { opciones, centro, radioPx, ancho } = props
  const d = radioPx + 46
  const arriba = centro.y - d - 34 > 0
  const angulos = (opciones.length === 1 ? [-90] : [-125, -55]).map(a => (arriba ? a : -a))
  return (
    <>
      {opciones.map((o, i) => {
        const rad = (angulos[i] * Math.PI) / 180
        return (
          <button
            key={o.etiqueta}
            className={styles.radial}
            style={{
              left: Math.min(ancho - 38, Math.max(38, centro.x + Math.cos(rad) * d)),
              top: centro.y + Math.sin(rad) * d,
            }}
            onClick={o.hacer}
          >
            {o.etiqueta}
          </button>
        )
      })}
    </>
  )
}
