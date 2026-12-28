import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import type { Lado, Pulgadas, Punto, Rol, UnidadEnMesa } from '../types/tablero'
import { MESA_ALTO, MESA_ANCHO } from '../types/tablero'
import type { ObjetivoMesa, PiezaTerreno, ZonaDespliegue } from '../types/tablero'
import { terrenoDePiezas } from '../data/tablero/footprints'
import { FUERA_DE_AMENAZA, areaDeObjetivo, controlObjetivo, distancia, distanciaEntrePuntos, movimiento } from '../engine/geometria'
import { ocDe } from '../engine/adjuntas'
import { laVe } from '../engine/ataque'
import { heridasMaximas, heridasTotales } from '../engine/heridas'
import { resolverUnidad } from '../engine/informe'
import type { Asiento, Camara } from './camara'
import {
  aSvg,
  aplicar,
  componer,
  encuadrar,
  invertir,
  matrizCamara,
  vistaDeAsiento,
  zoomEn,
} from './camara'
import { IconoTipo, TRAZO_ESTRELLA, calcularEtiquetas } from './fichas'
import styles from './MapaJuego.module.css'

// ─── Mapa en modo juego ──────────────────────────────────────────────────────
//
// Nació como prototipo P1 (src/prototipos/mapa) y pasó a ser el mapa de la app.
// Técnicas que se prueban aquí (design/plan-rediseno-ui.md, "Técnicas para el mapa"):
// cámara única con asiento, capas, etiquetas a tamaño constante, zona tocable
// mayor que la ficha, doble codificación del bando, ayudas solo al arrastrar,
// arrastre por encima del dedo y mapa de gestos fijo.

export type EstiloFicha = 'icono' | 'iniciales' | 'numero' | 'nombre'

/** Estilo «icono»: el detalle bajo la ficha crece con el zoom (px por pulgada). */
const ZOOM_INICIALES = 16
const ZOOM_NOMBRE = 30
export type ModoRejilla = 'arrastre' | 'siempre' | 'nunca'

/** Lo que el mapa dibuja de la mesa. Un `LayoutMesa` y `Partida['mesa']` lo cumplen. */
export interface MesaMapa {
  zonas: ZonaDespliegue[]
  objetivos: ObjetivoMesa[]
  piezas: PiezaTerreno[]
}

interface Props {
  unidades: UnidadEnMesa[]
  layout: MesaMapa
  rolPropio: Rol
  asiento: Asiento
  /** Gira la mesa para que tu borde quede de tu lado. */
  girarSegunLado: boolean
  estiloFicha: EstiloFicha
  rejilla: ModoRejilla
  mostrarZonaToque: boolean
  /** Al arrastrar, el recorrido avanza de media en media pulgada y la ficha se pega
   *  al borde del movimiento y a `distanciaIman` de las unidades enemigas. */
  iman: boolean
  /** Por defecto, justo fuera de la zona de amenaza: lo más cerca que se puede mover. */
  distanciaIman?: number
  /** Al soltar, el movimiento queda pendiente con botones de ±½" y confirmar. */
  ajusteFino: boolean
  /** Radio mínimo de la zona tocable, en px CSS. */
  radioToquePx: number
  seleccionada: string | null
  /** Hace destellar una ficha; `n` cambia para repetir el destello. */
  destacar: { id: string; n: number } | null
  /** Cambia de valor para pedir que se encuadre la mesa completa. */
  encuadrarSenal: number
  onSeleccionar: (id: string | null) => void
  onMover: (id: string, pos: Punto) => void
  onEscala: (pxPorPulgada: number) => void

  // ── Opcionales del P2 (turno guiado); el P1 no los usa ──
  /** Fichas que se pueden seleccionar pero no arrastrar. */
  bloqueadas?: Set<string>
  /** Fichas que ya actuaron en la fase: se dibujan apagadas. */
  atenuadas?: Set<string>
  /** Fichas que se pueden elegir como blanco: llevan un anillo que late. */
  blancos?: Set<string>
  /** Movimiento máximo según la acción elegida (p. ej. avanzar suma el D6). */
  movimientoDe?: (id: string) => number
  /** Contenido extra en la barra de ajuste fino, antes de confirmar. */
  extraAjuste?: (p: { id: string; recorrido: number; mov: number }) => ReactNode
  /** Contenido HTML sobre la ficha seleccionada (menú radial), sin arrastre en curso. */
  sobreSeleccion?: (p: { id: string; centro: Punto; radioPx: number; ancho: number; alto: number }) => ReactNode
  /** Colorea cada objetivo según quién lo controla y muestra la suma de OC. */
  mostrarControl?: boolean
  /** Las que dispararon hace poco: el terreno denso no las oculta. */
  reveladas?: string[]
  /** Arco de heridas restantes alrededor de las fichas dañadas. */
  mostrarHeridas?: boolean

  /** Arrastre libre, sin anillo, recorrido, imán ni ajuste fino: para desplegar. */
  libre?: boolean
  /** Al llegar desde las reservas: radio vetado alrededor de cada enemigo y banda útil
   *  desde el borde (null: toda la mesa). */
  insercion?: { lejos: Pulgadas; banda: Pulgadas | null; contra: Lado }

  // ── Opcionales del P3 (turno enemigo) ──
  /** Movimientos planeados: flecha desde la ficha hasta un fantasma en el destino. */
  flechas?: { id: string; hasta: Punto }[]
}

const COLOR_BANDO = { propio: '#2f6fb5', oponente: '#b23a3a' } as const

/** Cuánto se levanta la ficha por encima del dedo al arrastrar, en px. */
const ELEVACION_TOQUE = 44
/** Recorrido a partir del cual un toque pasa a ser arrastre. */
const UMBRAL_ARRASTRE = 8
const DOBLE_TOQUE_MS = 320

/** Precisión del movimiento: basta con media pulgada en la mesa. */
const PASO = 0.5
/** Distancia a la que el imán atrapa la ficha, en pulgadas. */
const IMAN_MARGEN = 0.3

type Marca = { tipo: 'maximo' } | { tipo: 'enfrentamiento'; enemigoId: string } | null

/** Movimiento soltado pero aún no confirmado (ajuste fino). */
interface Pendiente {
  id: string
  origen: Punto
  pos: Punto
  /** Dirección unitaria del recorrido, para los botones ±½". */
  dir: Punto
}

function limitarAMesa(p: Punto): Punto {
  return { x: Math.min(MESA_ANCHO, Math.max(0, p.x)), y: Math.min(MESA_ALTO, Math.max(0, p.y)) }
}

function mismoPunto(a: Punto, b: Punto): boolean {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
}

type Gesto =
  | { tipo: 'ninguno' }
  | {
      tipo: 'toque'
      pointerId: number
      inicio: Punto
      unidadId: string | null
      candidatos: string[]
      tactil: boolean
    }
  | {
      tipo: 'arrastre'
      pointerId: number
      unidadId: string
      origen: Punto
      /** Centro de la ficha menos el punto de contacto, en px de pantalla. */
      agarre: Punto
      tactil: boolean
    }
  | { tipo: 'pinza'; d0: number; v0: Punto; escala0: number }

export function MapaJuego(props: Props) {
  const {
    unidades,
    layout,
    rolPropio,
    asiento,
    girarSegunLado,
    estiloFicha,
    rejilla,
    mostrarZonaToque,
    radioToquePx,
    seleccionada,
    destacar,
    encuadrarSenal,
    onSeleccionar,
    onMover,
    onEscala,
    bloqueadas,
    atenuadas,
    blancos,
    movimientoDe,
    extraAjuste,
    sobreSeleccion,
    mostrarControl = false,
    mostrarHeridas = false,
    flechas,
    reveladas,
    libre = false,
    insercion,
    distanciaIman = FUERA_DE_AMENAZA,
  } = props
  const iman = props.iman && !libre
  const ajusteFino = props.ajusteFino && !libre

  const movDe = (u: UnidadEnMesa) =>
    movimientoDe ? movimientoDe(u.instanciaId) : movimiento(resolverUnidad(u)?.stats.MOV ?? '0')

  const contRef = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ ancho: 0, alto: 0 })
  const [camaraManual, setCamaraManual] = useState<Camara | null>(null)
  const [arrastre, setArrastre] = useState<{ id: string; origen: Punto; pos: Punto; marca: Marca } | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [selector, setSelector] = useState<{ en: Punto; ids: string[] } | null>(null)

  const gestoRef = useRef<Gesto>({ tipo: 'ninguno' })
  const punterosRef = useRef(new Map<number, Punto>())
  const ultimoToqueVacioRef = useRef<{ t: number; p: Punto } | null>(null)
  const frameRef = useRef<number | null>(null)
  const posPendienteRef = useRef<{ pos: Punto; marca: Marca } | null>(null)
  const marcaPrevRef = useRef<string | null>(null)

  // ── Tamaño del contenedor ───────────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = contRef.current
    if (!el) return
    const ro = new ResizeObserver(([entrada]) => {
      const { width, height } = entrada.contentRect
      setTam({ ancho: width, alto: height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ── Transformaciones ────────────────────────────────────────────────────────
  const tuBordeArriba = girarSegunLado && rolPropio === 'atacante'
  const vista = useMemo(() => vistaDeAsiento({ tuBordeArriba, asiento }), [tuBordeArriba, asiento])
  const camaraEncuadre = useMemo(
    () => encuadrar(vista, tam.ancho || 1, tam.alto || 1),
    [vista, tam]
  )
  const camara = camaraManual ?? camaraEncuadre
  const matriz = useMemo(() => componer(matrizCamara(camara), vista.matriz), [camara, vista])
  const inversa = useMemo(() => invertir(matriz), [matriz])

  // Cambiar de vista o pedirlo explícitamente vuelve a encuadrar.
  useEffect(() => setCamaraManual(null), [vista, encuadrarSenal])
  useEffect(() => onEscala(camara.escala), [camara.escala, onEscala])

  const terreno = useMemo(() => terrenoDePiezas(layout.piezas), [layout])
  const vivasConfirmadas = unidades.filter(u => !u.marcas.includes('destruida') && !u.marcas.includes('en_reserva'))

  // Si las unidades cambian desde fuera (deshacer, otra situación), el movimiento
  // pendiente deja de tener sentido.
  useEffect(() => setPendiente(null), [unidades])

  /** Unidades con el movimiento pendiente aplicado: es lo que se toca y arrastra. */
  const vivas = useMemo(
    () =>
      vivasConfirmadas.map(u =>
        pendiente && u.instanciaId === pendiente.id ? { ...u, pos: pendiente.pos } : u
      ),
    [vivasConfirmadas, pendiente]
  )

  /** Además, la posición en curso del arrastre. */
  const enMesa = useMemo(
    () => vivas.map(u => (arrastre && u.instanciaId === arrastre.id ? { ...u, pos: arrastre.pos } : u)),
    [vivas, arrastre]
  )

  const etiquetas = useMemo(() => calcularEtiquetas(unidades), [unidades])

  // ── Utilidades de pantalla ──────────────────────────────────────────────────
  function puntoLocal(e: { clientX: number; clientY: number }): Punto {
    const r = contRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function aMundo(p: Punto): Punto {
    return limitarAMesa(aplicar(inversa, p))
  }

  /**
   * Imán: el dedo no logra soltar en la décima exacta, así que el recorrido avanza
   * de media en media pulgada (si el movimiento es múltiplo de ½", eso ya clava el
   * borde del anillo) y, cerca de un enemigo, la ficha se pega a esa distancia.
   */
  function ajustarDestino(id: string, origen: Punto, bruto: Punto): { pos: Punto; marca: Marca } {
    if (!iman) return { pos: bruto, marca: null }
    const u = vivasConfirmadas.find(x => x.instanciaId === id)!

    let mejor: { e: UnidadEnMesa; dc: number; error: number } | null = null
    for (const e of vivasConfirmadas) {
      if (e.bando === u.bando) continue
      const dc = distanciaEntrePuntos(bruto, e.pos)
      const error = Math.abs(dc - u.radio - e.radio - distanciaIman)
      if (dc > 0 && error <= IMAN_MARGEN && (!mejor || error < mejor.error)) mejor = { e, dc, error }
    }
    if (mejor) {
      const k = (u.radio + mejor.e.radio + distanciaIman) / mejor.dc
      const pos = {
        x: mejor.e.pos.x + (bruto.x - mejor.e.pos.x) * k,
        y: mejor.e.pos.y + (bruto.y - mejor.e.pos.y) * k,
      }
      return { pos: limitarAMesa(pos), marca: { tipo: 'enfrentamiento', enemigoId: mejor.e.instanciaId } }
    }

    const d = distanciaEntrePuntos(origen, bruto)
    if (d === 0) return { pos: origen, marca: null }
    const dq = Math.round(d / PASO) * PASO
    const pos = limitarAMesa({
      x: origen.x + ((bruto.x - origen.x) * dq) / d,
      y: origen.y + ((bruto.y - origen.y) * dq) / d,
    })
    const mov = movDe(u)
    return { pos, marca: dq > 0 && dq === mov ? { tipo: 'maximo' } : null }
  }

  /** Ficha bajo el punto. Si el dedo cae fuera de toda ficha pero dentro de
   *  varias zonas tocables, devuelve los candidatos para abrir un selector. */
  function fichaEn(p: Punto): { id: string | null; candidatos: string[] } {
    const dentro: { id: string; d: number }[] = []
    const cerca: { id: string; d: number }[] = []
    for (const u of vivas) {
      const c = aplicar(matriz, u.pos)
      const d = Math.hypot(c.x - p.x, c.y - p.y)
      const rs = u.radio * camara.escala
      if (d <= rs) dentro.push({ id: u.instanciaId, d })
      else if (d <= Math.max(rs, radioToquePx)) cerca.push({ id: u.instanciaId, d })
    }
    if (dentro.length > 0) {
      dentro.sort((a, b) => a.d - b.d)
      return { id: dentro[0].id, candidatos: [] }
    }
    cerca.sort((a, b) => a.d - b.d)
    if (cerca.length === 1) return { id: cerca[0].id, candidatos: [] }
    return { id: cerca[0]?.id ?? null, candidatos: cerca.map(c => c.id) }
  }

  function programarPos(id: string, origen: Punto, destino: { pos: Punto; marca: Marca }) {
    posPendienteRef.current = destino
    if (frameRef.current != null) return
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      const p = posPendienteRef.current
      if (!p) return
      setArrastre({ id, origen, pos: p.pos, marca: p.marca })
      // Un toque de vibración al engancharse (si la tablet tiene motor; la Fire no).
      const clave = p.marca ? (p.marca.tipo === 'maximo' ? 'max' : p.marca.enemigoId) : null
      if (clave && clave !== marcaPrevRef.current) navigator.vibrate?.(12)
      marcaPrevRef.current = clave
    })
  }

  // ── Movimiento pendiente (ajuste fino) ──────────────────────────────────────
  function confirmarPendiente() {
    if (!pendiente) return
    if (!mismoPunto(pendiente.origen, pendiente.pos)) onMover(pendiente.id, pendiente.pos)
    setPendiente(null)
  }

  /** Mueve la ficha pendiente ½" a lo largo de su recorrido. Si quedó pegada
   *  a un enemigo (fuera de la cuadrícula de ½"), va a la media pulgada siguiente. */
  function pasoFino(signo: 1 | -1) {
    if (!pendiente) return
    const d = distanciaEntrePuntos(pendiente.origen, pendiente.pos)
    const enCuadricula = Math.abs(Math.round(d / PASO) * PASO - d) < 0.01
    const nd = Math.max(
      0,
      enCuadricula
        ? Math.round(d / PASO) * PASO + signo * PASO
        : (signo > 0 ? Math.ceil(d / PASO) : Math.floor(d / PASO)) * PASO
    )
    const pos = limitarAMesa({
      x: pendiente.origen.x + pendiente.dir.x * nd,
      y: pendiente.origen.y + pendiente.dir.y * nd,
    })
    setPendiente({ ...pendiente, pos })
  }

  function cancelarFrame() {
    if (frameRef.current != null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    posPendienteRef.current = null
  }

  function iniciarPinza() {
    const [a, b] = [...punterosRef.current.values()]
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    gestoRef.current = {
      tipo: 'pinza',
      d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      v0: { x: (mid.x - camara.tx) / camara.escala, y: (mid.y - camara.ty) / camara.escala },
      escala0: camara.escala,
    }
  }

  function limitarEscala(e: number): number {
    return Math.min(camaraEncuadre.escala * 8, Math.max(camaraEncuadre.escala * 0.7, e))
  }

  // ── Gestos ──────────────────────────────────────────────────────────────────
  function handleDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = puntoLocal(e)
    punterosRef.current.set(e.pointerId, p)
    setSelector(null)

    if (punterosRef.current.size === 2) {
      // El segundo dedo convierte cualquier gesto en pinza y cancela el arrastre.
      cancelarFrame()
      setArrastre(null)
      iniciarPinza()
      return
    }
    if (punterosRef.current.size > 2) return

    const { id, candidatos } = fichaEn(p)
    gestoRef.current = {
      tipo: 'toque',
      pointerId: e.pointerId,
      inicio: p,
      unidadId: id,
      candidatos,
      tactil: e.pointerType === 'touch',
    }
  }

  function handleMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!punterosRef.current.has(e.pointerId)) return
    const p = puntoLocal(e)
    punterosRef.current.set(e.pointerId, p)
    const g = gestoRef.current

    if (g.tipo === 'pinza') {
      const [a, b] = [...punterosRef.current.values()]
      if (!a || !b) return
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const escala = limitarEscala((g.escala0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0)
      setCamaraManual({ escala, tx: mid.x - g.v0.x * escala, ty: mid.y - g.v0.y * escala })
      return
    }

    if (g.tipo === 'toque' && g.pointerId === e.pointerId && g.unidadId && !bloqueadas?.has(g.unidadId)) {
      if (Math.hypot(p.x - g.inicio.x, p.y - g.inicio.y) < UMBRAL_ARRASTRE) return
      const u = vivas.find(x => x.instanciaId === g.unidadId)!
      const c = aplicar(matriz, u.pos)
      // Arrastrar otra ficha confirma la pendiente; volver a arrastrar la misma
      // conserva el origen, para que el anillo siga midiendo desde donde estaba.
      const sigue = pendiente?.id === u.instanciaId
      if (!sigue) confirmarPendiente()
      marcaPrevRef.current = null
      gestoRef.current = {
        tipo: 'arrastre',
        pointerId: e.pointerId,
        unidadId: u.instanciaId,
        origen: sigue ? pendiente!.origen : u.pos,
        agarre: { x: c.x - g.inicio.x, y: c.y - g.inicio.y },
        tactil: g.tactil,
      }
      onSeleccionar(u.instanciaId)
    }

    const ga = gestoRef.current
    if (ga.tipo === 'arrastre' && ga.pointerId === e.pointerId) {
      const elev = ga.tactil ? ELEVACION_TOQUE : 0
      const bruto = aMundo({ x: p.x + ga.agarre.x, y: p.y + ga.agarre.y - elev })
      programarPos(ga.unidadId, ga.origen, ajustarDestino(ga.unidadId, ga.origen, bruto))
    }
  }

  function handleUp(e: ReactPointerEvent<HTMLDivElement>) {
    const p = punterosRef.current.get(e.pointerId) ?? puntoLocal(e)
    punterosRef.current.delete(e.pointerId)
    const g = gestoRef.current

    if (g.tipo === 'pinza') {
      if (punterosRef.current.size === 0) gestoRef.current = { tipo: 'ninguno' }
      return
    }

    if (g.tipo === 'arrastre' && g.pointerId === e.pointerId) {
      const final = posPendienteRef.current?.pos ?? arrastre?.pos
      cancelarFrame()
      setArrastre(null)
      if (final) {
        if (!ajusteFino) {
          onMover(g.unidadId, final)
        } else if (mismoPunto(final, g.origen)) {
          setPendiente(null)
        } else {
          const largo = distanciaEntrePuntos(g.origen, final)
          setPendiente({
            id: g.unidadId,
            origen: g.origen,
            pos: final,
            dir: { x: (final.x - g.origen.x) / largo, y: (final.y - g.origen.y) / largo },
          })
        }
      }
    } else if (g.tipo === 'toque' && g.pointerId === e.pointerId) {
      // Tocar cualquier cosa que no sea la ficha pendiente confirma su movimiento.
      if (pendiente && g.unidadId !== pendiente.id) confirmarPendiente()
      if (g.candidatos.length > 1) {
        setSelector({ en: p, ids: g.candidatos })
      } else if (g.unidadId) {
        onSeleccionar(g.unidadId)
      } else {
        onSeleccionar(null)
        const ahora = performance.now()
        const prev = ultimoToqueVacioRef.current
        if (prev && ahora - prev.t < DOBLE_TOQUE_MS && Math.hypot(prev.p.x - p.x, prev.p.y - p.y) < 30) {
          setCamaraManual(null)
          ultimoToqueVacioRef.current = null
        } else {
          ultimoToqueVacioRef.current = { t: ahora, p }
        }
      }
    }
    gestoRef.current = { tipo: 'ninguno' }
  }

  function handleCancel(e: ReactPointerEvent<HTMLDivElement>) {
    punterosRef.current.delete(e.pointerId)
    cancelarFrame()
    setArrastre(null)
    gestoRef.current = { tipo: 'ninguno' }
  }

  // Rueda: el trackpad del Mac manda el pellizco como rueda con ctrlKey, y el
  // desplazamiento con dos dedos como rueda sin modificadores.
  const camaraRef = useRef(camara)
  camaraRef.current = camara
  const limitarRef = useRef(limitarEscala)
  limitarRef.current = limitarEscala
  useEffect(() => {
    const el = contRef.current
    if (!el) return
    function onWheel(e: WheelEvent) {
      e.preventDefault()
      const c = camaraRef.current
      if (e.ctrlKey) {
        const r = el!.getBoundingClientRect()
        const escala = limitarRef.current(c.escala * Math.exp(-e.deltaY * 0.01))
        setCamaraManual(zoomEn(c, { x: e.clientX - r.left, y: e.clientY - r.top }, escala))
      } else {
        setCamaraManual({ ...c, tx: c.tx - e.deltaX, ty: c.ty - e.deltaY })
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // ── Derivados para dibujar ──────────────────────────────────────────────────
  const unidadSel = enMesa.find(u => u.instanciaId === seleccionada) ?? null

  const mediciones = useMemo(() => {
    if (!unidadSel || arrastre) return []
    return enMesa
      .filter(u => u.bando !== unidadSel.bando)
      .map(u => ({ u, d: distancia(unidadSel, u), ldv: laVe(unidadSel, u, { terreno, reveladas }) }))
      .filter(m => m.d <= 24)
      .sort((a, b) => a.d - b.d)
      .slice(0, 5)
  }, [unidadSel, enMesa, terreno, reveladas, arrastre])

  /** Movimiento en curso: el arrastre o, al soltar, el pendiente de confirmar. */
  const ayuda = arrastre ?? pendiente
  const arrastrada = ayuda ? enMesa.find(u => u.instanciaId === ayuda.id) ?? null : null
  const movArrastre = arrastrada ? movDe(arrastrada) : 0
  const recorrido = ayuda ? Math.round(distanciaEntrePuntos(ayuda.origen, ayuda.pos) * 10) / 10 : 0
  const excede = ayuda != null && recorrido > movArrastre
  const marca = arrastre?.marca ?? null
  const enemigoEnganchado =
    marca?.tipo === 'enfrentamiento' ? enMesa.find(u => u.instanciaId === marca.enemigoId) ?? null : null

  /**
   * Etiquetas de distancia junto a cada blanco, no a mitad de línea: a mitad de
   * línea se apilaban entre sí y tapaban fichas. Si una choca con otra ya puesta,
   * o con una ficha, se aleja por la línea; si no encuentra hueco, se omite (el
   * panel la lista).
   * Sin LdV la línea va punteada y la etiqueta atenuada; el texto queda corto.
   */
  const etiquetasDistancia = (() => {
    if (!unidadSel) return []
    const a = aplicar(matriz, unidadSel.pos)
    const fichas = enMesa.map(u => ({ c: aplicar(matriz, u.pos), r: u.radio * camara.escala + 3 }))
    /** ¿La pastilla de ancho w centrada en (x, y) toca el círculo de alguna ficha? */
    const tapaFicha = (x: number, y: number, w: number) =>
      fichas.some(f => {
        const dx = Math.max(Math.abs(f.c.x - x) - w / 2, 0)
        const dy = Math.max(Math.abs(f.c.y - y) - 12, 0)
        return dx * dx + dy * dy < f.r * f.r
      })
    const puestas: { x: number; y: number; w: number }[] = []
    const res: { id: string; x: number; y: number; texto: string; tenue: boolean }[] = []
    for (const m of mediciones) {
      const b = aplicar(matriz, m.u.pos)
      const largo = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const ux = (a.x - b.x) / largo
      const uy = (a.y - b.y) / largo
      const texto = `${m.d}"`
      const w = anchoPastilla(texto)
      const rs = m.u.radio * camara.escala
      for (const extra of [w / 2 + 8, w / 2 + 34, w / 2 + 60, w / 2 + 86]) {
        const d = rs + extra
        if (d > largo - 10) break
        const x = b.x + ux * d
        const y = b.y + uy * d
        const choca = puestas.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 4 && Math.abs(p.y - y) < 28)
        if (!choca && !tapaFicha(x, y, w)) {
          puestas.push({ x, y, w })
          res.push({ id: m.u.instanciaId, x, y, texto, tenue: !m.ldv })
          break
        }
      }
    }
    return res
  })()

  const verRejilla = rejilla === 'siempre' || (rejilla === 'arrastre' && ayuda != null)
  const s = (p: Punto) => aplicar(matriz, p)
  const pts = (poly: Punto[]) => poly.map(p => `${p.x},${p.y}`).join(' ')

  return (
    <div
      ref={contRef}
      className={styles.contenedor}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      // Firefox y Silk abren un menú contextual con la pulsación larga.
      onContextMenu={e => e.preventDefault()}
    >
      <svg className={styles.svg} width={tam.ancho} height={tam.alto}>
        {/* ── Capa mundo: todo en pulgadas, transformado por la cámara ── */}
        <g transform={aSvg(matriz)}>
          <rect x={0} y={0} width={MESA_ANCHO} height={MESA_ALTO} className={styles.mesa} />

          {layout.zonas.map(z => (
            <polygon
              key={z.rol}
              points={pts(z.poligono)}
              className={z.rol === rolPropio ? styles.zonaPropia : styles.zonaEnemiga}
            />
          ))}

          {verRejilla && <Rejilla />}

          <line x1={0} y1={MESA_ALTO / 2} x2={MESA_ANCHO} y2={MESA_ALTO / 2} className={styles.centro} vectorEffect="non-scaling-stroke" />
          <line x1={MESA_ANCHO / 2} y1={0} x2={MESA_ANCHO / 2} y2={MESA_ALTO} className={styles.centro} vectorEffect="non-scaling-stroke" />

          {terreno.map(t => (
            <polygon
              key={t.id}
              points={pts(t.poligono)}
              className={t.esDenso ? styles.terrenoDenso : styles.terrenoLigero}
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* El objetivo es su área de terreno; sin terreno cargado, 3" desde el marcador. */}
          {layout.objetivos.flatMap(o => {
            const area = areaDeObjetivo(o, terreno)
            return area.length > 0
              ? area.map((p, i) => (
                  <polygon key={`${o.id}-${i}`} points={pts(p)} className={styles.anilloObjetivo} vectorEffect="non-scaling-stroke" />
                ))
              : [<circle key={o.id} cx={o.pos.x} cy={o.pos.y} r={3} className={styles.anilloObjetivo} vectorEffect="non-scaling-stroke" />]
          })}

          {insercion && insercion.banda !== null && (
            <rect
              x={insercion.banda}
              y={insercion.banda}
              width={MESA_ANCHO - insercion.banda * 2}
              height={MESA_ALTO - insercion.banda * 2}
              className={styles.fueraDeBanda}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {insercion &&
            vivas
              .filter(u => u.bando === insercion.contra)
              .map(u => (
                <circle
                  key={u.instanciaId}
                  cx={u.pos.x}
                  cy={u.pos.y}
                  r={u.radio + insercion.lejos}
                  className={styles.vetado}
                  vectorEffect="non-scaling-stroke"
                />
              ))}

          {/* Ayudas de arrastre: anillo de movimiento, fantasma y recorrido */}
          {!libre && ayuda && arrastrada && (
            <>
              <circle
                cx={ayuda.origen.x}
                cy={ayuda.origen.y}
                r={movArrastre}
                className={excede ? styles.anilloMovExcede : marca?.tipo === 'maximo' ? styles.anilloMovIman : styles.anilloMov}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={ayuda.origen.x}
                cy={ayuda.origen.y}
                r={arrastrada.radio}
                className={styles.fantasma}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={ayuda.origen.x}
                y1={ayuda.origen.y}
                x2={ayuda.pos.x}
                y2={ayuda.pos.y}
                className={excede ? styles.recorridoExcede : styles.recorrido}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}

          {/* Imán: la distancia a la que quedó del enemigo */}
          {arrastrada && enemigoEnganchado && (
            <circle
              cx={enemigoEnganchado.pos.x}
              cy={enemigoEnganchado.pos.y}
              r={enemigoEnganchado.radio + distanciaIman}
              className={styles.anilloEnfrentamiento}
              vectorEffect="non-scaling-stroke"
            />
          )}

          {unidadSel &&
            mediciones.map(m => (
              <line
                key={m.u.instanciaId}
                x1={unidadSel.pos.x}
                y1={unidadSel.pos.y}
                x2={m.u.pos.x}
                y2={m.u.pos.y}
                className={m.ldv ? styles.medicion : styles.medicionSinLdv}
                vectorEffect="non-scaling-stroke"
              />
            ))}

        </g>

        {/* ── Distancias: sobre el terreno pero DEBAJO de las fichas, para que una
             etiqueta nunca tape una unidad ── */}
        <g>
          {flechas?.map(f => {
            const u = enMesa.find(x => x.instanciaId === f.id)
            if (!u) return null
            const a = s(u.pos)
            const b = s(f.hasta)
            const rs = u.radio * camara.escala
            const largo = Math.hypot(b.x - a.x, b.y - a.y)
            const d = Math.round(distanciaEntrePuntos(u.pos, f.hasta) * 10) / 10
            const fantasma =
              u.bando === 'propio' ? (
                <circle cx={b.x} cy={b.y} r={rs} className={styles.destinoPlan} />
              ) : (
                <rect
                  x={b.x - rs * 0.89}
                  y={b.y - rs * 0.89}
                  width={rs * 1.78}
                  height={rs * 1.78}
                  rx={rs * 0.3}
                  className={styles.destinoPlan}
                />
              )
            if (largo < rs * 2 + 6) return <g key={f.id}>{fantasma}</g>
            // Flecha del borde de la ficha al borde del fantasma, con punta.
            const ux = (b.x - a.x) / largo
            const uy = (b.y - a.y) / largo
            const x1 = a.x + ux * (rs + 3)
            const y1 = a.y + uy * (rs + 3)
            const x2 = b.x - ux * (rs + 3)
            const y2 = b.y - uy * (rs + 3)
            const p = 11
            const punta = `${x2},${y2} ${x2 - ux * p - uy * p * 0.6},${y2 - uy * p + ux * p * 0.6} ${x2 - ux * p + uy * p * 0.6},${y2 - uy * p - ux * p * 0.6}`
            return (
              <g key={f.id}>
                {fantasma}
                <line x1={x1} y1={y1} x2={x2 - ux * p * 0.6} y2={y2 - uy * p * 0.6} className={styles.flechaPlan} />
                <polygon points={punta} className={styles.puntaPlan} />
                <Pastilla x={(x1 + x2) / 2} y={(y1 + y2) / 2} texto={`${d}"`} fuerte />
              </g>
            )
          })}
          {etiquetasDistancia.map(e => (
            <Pastilla key={e.id} x={e.x} y={e.y} texto={e.texto} tenue={e.tenue} />
          ))}
        </g>

        <g transform={aSvg(matriz)}>
          {/* Fichas: propias redondas, enemigas cuadradas */}
          {enMesa.map(u =>
            u.bando === 'propio' ? (
              <circle
                key={u.instanciaId}
                opacity={atenuadas?.has(u.instanciaId) ? 0.4 : 1}
                cx={u.pos.x}
                cy={u.pos.y}
                r={u.radio}
                fill={COLOR_BANDO.propio}
                className={etiquetas.get(u.instanciaId)?.personaje ? styles.fichaPersonaje : styles.ficha}
                vectorEffect="non-scaling-stroke"
              />
            ) : (
              <rect
                key={u.instanciaId}
                opacity={atenuadas?.has(u.instanciaId) ? 0.4 : 1}
                x={u.pos.x - u.radio * 0.89}
                y={u.pos.y - u.radio * 0.89}
                width={u.radio * 1.78}
                height={u.radio * 1.78}
                rx={u.radio * 0.3}
                fill={COLOR_BANDO.oponente}
                className={etiquetas.get(u.instanciaId)?.personaje ? styles.fichaPersonaje : styles.ficha}
                vectorEffect="non-scaling-stroke"
              />
            )
          )}
        </g>

        {/* ── Capa pantalla: tamaño constante, no escala con el zoom ── */}
        <g>
          {layout.objetivos.map(o => {
            const c = s(o.pos)
            const ctrl = mostrarControl
              ? controlObjetivo(o, enMesa, ocDe, terreno)
              : null
            const claseObj =
              ctrl?.controlaA === 'propio'
                ? styles.objetivoPropio
                : ctrl?.controlaA === 'oponente'
                  ? styles.objetivoEnemigo
                  : styles.objetivo
            return (
              <g key={o.id}>
                {ctrl && (ctrl.propio > 0 || ctrl.oponente > 0) && (
                  <Pastilla
                    x={c.x}
                    y={c.y + 25}
                    texto={`${ctrl.propio} – ${ctrl.oponente}`}
                    // Azul lo tuyo, rojo lo de la IA, como las fichas.
                    contenido={
                      <>
                        <tspan className={styles.ocPropio}>{ctrl.propio}</tspan> – <tspan className={styles.ocEnemigo}>{ctrl.oponente}</tspan>
                      </>
                    }
                  />
                )}
                <circle cx={c.x} cy={c.y} r={11} className={claseObj} />
                <text x={c.x} y={c.y} className={styles.objetivoIcono}>
                  {o.tipo === 'central' ? '✚' : o.tipo === 'local' ? '⌂' : '◆'}
                </text>
              </g>
            )
          })}

          {mostrarZonaToque &&
            enMesa.map(u => {
              const c = s(u.pos)
              return (
                <circle
                  key={u.instanciaId}
                  cx={c.x}
                  cy={c.y}
                  r={Math.max(u.radio * camara.escala, radioToquePx)}
                  className={styles.zonaToque}
                />
              )
            })}

          {enMesa.map(u => {
            const c = s(u.pos)
            const rs = u.radio * camara.escala
            const et = etiquetas.get(u.instanciaId)!
            const sel = u.instanciaId === seleccionada
            const enArrastre = arrastre?.id === u.instanciaId
            // Las insignias se salen del borde en fichas chicas para no tapar el centro.
            const off = Math.max(rs * 0.75, 16)
            const tamIcono = Math.min(22, Math.max(13, rs * 1.15))
            const bajo =
              estiloFicha === 'nombre'
                ? et.nombre
                : estiloFicha === 'icono' && camara.escala >= ZOOM_NOMBRE
                  ? et.nombre
                  : estiloFicha === 'icono' && camara.escala >= ZOOM_INICIALES
                    ? et.ini
                    : null
            const herida = (() => {
              if (!mostrarHeridas) return null
              const her = resolverUnidad(u)?.stats.HER ?? 1
              const max = heridasMaximas(u, her)
              const frac = max > 0 ? heridasTotales(u, her) / max : 1
              return frac < 1 ? frac : null
            })()
            return (
              <g key={u.instanciaId} opacity={atenuadas?.has(u.instanciaId) ? 0.55 : 1}>
                {sel && <circle cx={c.x} cy={c.y} r={rs + 6} className={styles.halo} />}
                {herida != null && (() => {
                  // Vida restante como arco desde las 12, en sentido horario.
                  const r = rs + (sel ? 11 : 4)
                  const largo = 2 * Math.PI * r
                  return (
                    <g transform={`rotate(-90 ${c.x} ${c.y})`}>
                      <circle cx={c.x} cy={c.y} r={r} className={styles.heridaPista} />
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={r}
                        className={herida > 0.5 ? styles.heridaAlta : herida > 0.25 ? styles.heridaMedia : styles.heridaBaja}
                        strokeDasharray={`${largo * herida} ${largo}`}
                      />
                    </g>
                  )
                })()}
                {blancos?.has(u.instanciaId) && <circle cx={c.x} cy={c.y} r={rs + 9} className={styles.blanco} />}
                {destacar?.id === u.instanciaId && (
                  <circle key={destacar.n} cx={c.x} cy={c.y} r={rs + 10} className={styles.destello} />
                )}

                {estiloFicha === 'icono' && (
                  <g className={styles.iconoFicha}>
                    <IconoTipo tipo={et.tipo} tam={tamIcono} x={c.x - tamIcono / 2} y={c.y - tamIcono / 2} color="#fff" />
                  </g>
                )}
                {estiloFicha === 'iniciales' && (
                  <text x={c.x} y={c.y} className={styles.textoFicha}>
                    {et.ini}
                  </text>
                )}
                {(estiloFicha === 'numero' || estiloFicha === 'nombre') && (
                  <text x={c.x} y={c.y} className={styles.textoFicha}>
                    {u.miniaturas}
                  </text>
                )}

                {(estiloFicha === 'iniciales' || estiloFicha === 'icono') && u.miniaturas > 1 && (
                  <g>
                    <circle cx={c.x + off} cy={c.y - off} r={9} className={styles.insignia} />
                    <text x={c.x + off} y={c.y - off} className={styles.textoInsignia}>
                      {u.miniaturas}
                    </text>
                  </g>
                )}

                {/* Personaje: borde dorado en la ficha y una estrella chica montada sobre
                    el borde, en la esquina opuesta, para no invadir a las vecinas. */}
                {et.personaje && (() => {
                  const oe = Math.max(rs * 0.72, 9)
                  return (
                    <g>
                      <circle cx={c.x - oe} cy={c.y - oe} r={7} className={styles.insigniaPersonaje} />
                      <path
                        d={TRAZO_ESTRELLA}
                        transform={`translate(${c.x - oe - 5} ${c.y - oe - 5}) scale(${10 / 24})`}
                        className={styles.estrella}
                      />
                    </g>
                  )
                })()}

                {bajo && !enArrastre && (
                  estiloFicha === 'nombre' ? (
                    <Pastilla x={c.x} y={c.y + rs + 14} texto={bajo} fuerte={sel} />
                  ) : (
                    <text x={c.x} y={c.y + rs + 11} className={sel ? styles.etiquetaBajoSel : styles.etiquetaBajo}>
                      {bajo}
                    </text>
                  )
                )}
              </g>
            )
          })}

          {!libre && arrastre && arrastrada && (() => {
            const c = s(arrastre.pos)
            const rs = arrastrada.radio * camara.escala
            return (
              <Pastilla
                x={c.x}
                y={c.y - rs - 18}
                texto={
                  marca?.tipo === 'enfrentamiento'
                    ? `${recorrido}" · a ${String(distanciaIman).replace('.', ',')}" del enemigo`
                    : `${recorrido}" de ${movArrastre}"`
                }
                alerta={excede}
                fuerte
              />
            )
          })()}
        </g>
      </svg>

      {pendiente && !arrastre && (
        <div
          className={styles.barraAjuste}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
        >
          <button className={styles.botonAjuste} onClick={() => setPendiente(null)} aria-label="Cancelar movimiento">
            <IconoAjuste d="M6 6l12 12M18 6L6 18" />
          </button>
          <button className={styles.botonAjuste} onClick={() => pasoFino(-1)} disabled={recorrido <= 0} aria-label="Media pulgada menos">
            −½"
          </button>
          <span className={excede ? styles.lecturaExcede : styles.lectura}>
            {recorrido}" de {movArrastre}"
          </span>
          <button className={styles.botonAjuste} onClick={() => pasoFino(1)} aria-label="Media pulgada más">
            +½"
          </button>
          {extraAjuste?.({ id: pendiente.id, recorrido, mov: movArrastre })}
          <button className={styles.botonConfirmar} onClick={confirmarPendiente} aria-label="Confirmar movimiento">
            <IconoAjuste d="M5 12.5l4.5 4.5L19 7.5" />
          </button>
        </div>
      )}

      {sobreSeleccion && unidadSel && !arrastre && !pendiente && !selector && (
        <div
          className={styles.capaSobre}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
        >
          {sobreSeleccion({
            id: unidadSel.instanciaId,
            centro: s(unidadSel.pos),
            radioPx: unidadSel.radio * camara.escala,
            ancho: tam.ancho,
            alto: tam.alto,
          })}
        </div>
      )}

      {selector && (
        <div
          className={styles.selector}
          style={{ left: selector.en.x, top: selector.en.y }}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
        >
          {selector.ids.map(id => {
            const u = enMesa.find(x => x.instanciaId === id)!
            return (
              <button
                key={id}
                className={styles.opcionSelector}
                onClick={() => {
                  onSeleccionar(id)
                  setSelector(null)
                }}
              >
                <span className={u.bando === 'propio' ? styles.puntoPropio : styles.puntoEnemigo}>
                  <IconoTipo tipo={etiquetas.get(id)!.tipo} tam={16} color="#fff" />
                </span>
                {etiquetas.get(id)?.completo}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Rejilla() {
  const lineas: JSX.Element[] = []
  for (let x = 1; x < MESA_ANCHO; x++) {
    lineas.push(
      <line key={`v${x}`} x1={x} y1={0} x2={x} y2={MESA_ALTO} className={x % 6 === 0 ? styles.rejillaGruesa : styles.rejillaFina} vectorEffect="non-scaling-stroke" />
    )
  }
  for (let y = 1; y < MESA_ALTO; y++) {
    lineas.push(
      <line key={`h${y}`} x1={0} y1={y} x2={MESA_ANCHO} y2={y} className={y % 6 === 0 ? styles.rejillaGruesa : styles.rejillaFina} vectorEffect="non-scaling-stroke" />
    )
  }
  return <g>{lineas}</g>
}

/** Ícono de trazo: los glifos ✕ y ✓ no están garantizados en la fuente de la Fire. */
function IconoAjuste({ d }: { d: string }) {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

function anchoPastilla(texto: string): number {
  return texto.length * 7.6 + 16
}

/** Etiqueta con fondo, centrada en (x, y), a tamaño constante de pantalla. */
function Pastilla(props: {
  x: number
  y: number
  texto: string
  fuerte?: boolean
  tenue?: boolean
  alerta?: boolean
  /** Reemplaza a `texto`, que solo da el ancho. */
  contenido?: ReactNode
}) {
  const { x, y, texto, contenido, fuerte, tenue, alerta } = props
  const ancho = anchoPastilla(texto)
  const clase = alerta ? styles.pastillaAlerta : fuerte ? styles.pastillaFuerte : tenue ? styles.pastillaTenue : styles.pastilla
  return (
    <g className={clase}>
      <rect x={x - ancho / 2} y={y - 12} width={ancho} height={24} rx={12} />
      <text x={x} y={y}>
        {contenido ?? texto}
      </text>
    </g>
  )
}
