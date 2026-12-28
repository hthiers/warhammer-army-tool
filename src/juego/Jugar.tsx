import { useEffect, useMemo, useState } from 'react'
import type { Fase, Punto, UnidadEnMesa } from '../types/tablero'
import type { EstadoUnidadFase, Partida, PasoCombate } from '../partida/tipos'
import type { AccionEstado } from '../partida/reducer'
import { reveladasEn } from '../partida/reducer'
import { enVigor } from '../partida/estratagemasIA'
import { GUIA_FASE, MARCA_DE_ACCION, aptitud, estaHecha, estaViva, trabadaCon } from '../partida/fases'
import { usoDe, vigentesEn } from '../partida/misEstratagemas'
import { alcanceDeCombate, aptitudCombate, motivoNoMueve, pasoDe, puedeMoverEnCombate, quienActua } from '../partida/combate'
import {
  BANDA_DEL_BORDE,
  LEJOS_DEL_ENEMIGO,
  llegaRapido,
  motivoNoInserta,
  puedeLlegar,
  reservasDe,
  sugerirInsercion,
  ultimaOportunidad,
} from '../partida/reservas'
import type { AccionIA } from '../partida/oponente'
import { claveIA, decidirIA, evasivos, nombreDirectiva, planDe, preventivos, tocaIA } from '../partida/oponente'
import { conSemicompania, conVision, permisosDe, usaDoctrinas } from '../partida/permisos'
import { DOCTRINAS_COMBATE } from '../data/spacemarines/reglasFaccion'
import { terrenoDePiezas } from '../data/tablero/footprints'
import { armasDe, blancosDe, conPerdidas, danoPorRiesgo, enCampo, esUnica, motivoNoBlanco } from '../engine/ataque'
import { FUERA_DE_AMENAZA, distanciaEntrePuntos, movimiento } from '../engine/geometria'
import { resolverUnidad } from '../engine/informe'
import {
  COSTE_VUELO,
  anchoDePaso,
  atraviesaDenso,
  chocaConDenso,
  cruza,
  elementosDensos,
  puedeVolar,
  rutasDesde,
} from '../engine/rutas'
import { MapaJuego } from '../mapa/MapaJuego'
import { Icono, TRAZOS } from '../mapa/Icono'
import { TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../mapa/dispositivos'
import { AtaqueIA } from './AtaqueIA'
import { BotonPantallaCompleta } from './BotonPantallaCompleta'
import type { PestanaConsulta } from './Consultar'
import { Consultar } from './Consultar'
import { DialogoDoctrina } from './DialogoDoctrina'
import { DialogoMarcador } from './DialogoMarcador'
import { DialogoRiesgo } from './DialogoRiesgo'
import { DialogoTirada } from './DialogoTirada'
import { Leyenda } from './Leyenda'
import { PanelAtaque } from './PanelAtaque'
import { PanelUnidad } from './PanelUnidad'
import { TarjetaIA } from './TarjetaIA'
import { TarjetaLlegada } from './TarjetaLlegada'
import styles from './Jugar.module.css'

// ─── Jugar ───────────────────────────────────────────────────────────────────
//
// Tu turno guiado por fase, con el patrón validado en P2: arrastrar es mover, las
// demás acciones salen en abanico sobre la ficha, «faltan N» lleva a la siguiente y
// deshacer revierte la última. Un ataque abierto (`juego.ataque`) bloquea lo demás: el
// mapa espera el blanco y hay que cerrarlo antes de seguir.
//
// La IA (partida/oponente.ts) actúa de a una acción, con el patrón de P3: tarjeta y
// flecha, «Hecho» o «No cabe». En la fase de combate actúan los dos bandos, alternados.

const NOMBRE_FASE: Record<Fase, string> = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
  final: 'Final',
}

/** Del paso de la fase de combate; el último es solo el cierre. */
const NOMBRE_PASO: Record<PasoCombate['paso'], string> = {
  agruparse: 'agruparse',
  combatir: 'combatir',
  consolidar: 'consolidar',
  fin: '',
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
  const [eligeDoctrina, setEligeDoctrina] = useState(false)
  const [consulta, setConsulta] = useState(false)
  const [pestana, setPestana] = useState<PestanaConsulta>('estratagemas')
  const [consultada, setConsultada] = useState<string | null>(null)
  const [tirada, setTirada] = useState<{ id: string; para: 'avanzar' | 'cargar' | 'liderazgo' } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  /** Unidad tuya que llega desde las reservas, mientras eliges dónde. */
  const [llegando, setLlegando] = useState<{ id: string; pos: Punto } | null>(null)
  const [huida, setHuida] = useState<string | null>(null)
  const radioToquePx = useMemo(() => (TOQUE_MIN_MM * pxPorMm(cargarDispositivo())) / 2, [])

  const { juego } = partida
  const unidadTirada = partida.mesa.unidades.find(u => u.instanciaId === tirada?.id) ?? null
  const { fase, estadoFase } = juego
  const unidadHuida = partida.mesa.unidades.find(u => u.instanciaId === huida) ?? null
  const { unidades } = partida.mesa
  const tuTurno = juego.turnoDe === 'propio'
  const terreno = useMemo(() => terrenoDePiezas(partida.mesa.piezas), [partida.mesa.piezas])

  const unicas = juego.unicas
  const { doctrina, doctrinaDe } = juego
  const { preparacion } = partida
  // Solo depende de las doctrinas y de los ejércitos.
  const permisos = useMemo(() => permisosDe(partida), [doctrina, doctrinaDe, preparacion])
  const { ultimoDisparo, ronda, turnoDe } = juego
  const reveladas = useMemo(() => reveladasEn(partida), [ultimoDisparo, ronda, turnoDe])
  const reglas = useMemo(
    () => ({ unidades, terreno, unicas: unicas ?? [], permisos, reveladas }),
    [unidades, terreno, unicas, permisos, reveladas]
  )

  // ── Ataque abierto ──
  const ataque = juego.ataque ?? null
  const atacante = unidades.find(u => u.instanciaId === ataque?.atacanteId) ?? null
  const blanco = unidades.find(u => u.instanciaId === ataque?.blancoId) ?? null
  const modo = ataque?.modo
  const ctx = useMemo(() => (modo ? { ...reglas, modo } : null), [reglas, modo])
  const blancos = useMemo(
    () => (atacante && ctx && !blanco ? new Set(blancosDe(atacante, ctx).map(u => u.instanciaId)) : undefined),
    [atacante, ctx, blanco]
  )

  const aptitudes = useMemo(
    () =>
      new Map(
        unidades
          .filter(u => u.bando === 'propio' && estaViva(u))
          .map(u => [u.instanciaId, fase === 'combate' ? aptitudCombate(partida, u) : aptitud(u, fase, reglas)])
      ),
    [partida, unidades, fase, reglas]
  )
  // ── La IA ──
  const leToca = tocaIA(partida)
  const plan = planDe(partida)
  const decidido = plan?.clave === claveIA(partida)
  useEffect(() => {
    if (leToca && !decidido) despachar({ tipo: 'fijarPlanOponente', plan: decidirIA(partida, plan) })
  }, [leToca, decidido, partida, plan, despachar])
  const accionIA = leToca && decidido ? plan!.accion : null
  const actorIA = unidades.find(u => u.instanciaId === accionIA?.id) ?? null
  const blancoIA = unidades.find(u => u.instanciaId === accionIA?.blancoId) ?? null
  /** Mientras le quede algo por hacer, tú esperas. */
  const actuaIA = leToca && (!decidido || accionIA !== null)
  const [ajustando, setAjustando] = useState(false)
  const idIA = accionIA?.id
  const claveAccion = accionIA ? `${plan!.clave}-${idIA}` : null
  useEffect(() => {
    setAjustando(false)
    if (idIA) setDestacar(d => ({ id: idIA, n: (d?.n ?? 0) + 1 }))
  }, [claveAccion, idIA])

  // ── Reservas ──
  const enPuerta = llegando ?? (accionIA?.tipo === 'llegar' ? { id: accionIA.id, pos: accionIA.hasta! } : null)
  const quienLlega = unidades.find(u => u.instanciaId === enPuerta?.id) ?? null
  // Estable entre dibujos: el mapa descarta el movimiento pendiente si la lista cambia.
  const enMapa = useMemo(
    () =>
      enPuerta
        ? unidades.map(u =>
            u.instanciaId === enPuerta.id ? { ...u, pos: enPuerta.pos, marcas: u.marcas.filter(m => m !== 'en_reserva') } : u
          )
        : unidades,
    [unidades, enPuerta?.id, enPuerta?.pos.x, enPuerta?.pos.y]
  )
  const motivoLlegada = llegando && quienLlega ? motivoNoInserta(partida, quienLlega, llegando.pos) : null

  const combate = fase === 'combate'
  const { paso } = pasoDe(partida)
  // La IA no tiene más que mover en este paso: sigue solo.
  const pasaSola = combate && leToca && decidido && !accionIA && (paso === 'agruparse' || paso === 'consolidar')
  useEffect(() => {
    if (pasaSola) despachar({ tipo: 'siguientePaso', sola: true })
  }, [pasaSola, partida, despachar])
  /** Puedes actuar con tus unidades: en tu turno, o en combate cuando te toca elegir. */
  const teToca = !actuaIA && (combate ? quienActua(partida) === 'propio' : tuTurno)

  const pendientes = teToca
    ? unidades.filter(u => aptitudes.get(u.instanciaId)?.apta && !estaHecha(estadoFase[u.instanciaId]))
    : []
  const hechas = useMemo(
    () => new Set(Object.entries(estadoFase).filter(([, e]) => estaHecha(e)).map(([id]) => id)),
    [estadoFase]
  )

  /** Las que se pueden arrastrar ahora. */
  const arrastrable = (u: UnidadEnMesa): boolean => {
    if (llegando) return u.instanciaId === llegando.id
    if (ataque) return false
    if (actuaIA) return ajustando && u.instanciaId === accionIA?.id
    if (combate) return teToca && u.bando === 'propio' && puedeMoverEnCombate(partida, u)
    if (!tuTurno) return false
    if (u.bando !== 'propio' || hechas.has(u.instanciaId)) return false
    return fase === 'movimiento' || (fase === 'carga' && estadoFase[u.instanciaId]?.accion === 'carga')
  }
  const bloqueadas = new Set(enMapa.filter(u => !arrastrable(u)).map(u => u.instanciaId))

  /** Con un ataque abierto se apaga todo lo que no participa. */
  const fueraDeFoco = ataque
    ? new Set(
        unidades
          .map(u => u.instanciaId)
          .filter(id => id !== ataque.atacanteId && id !== ataque.blancoId && !blancos?.has(id))
      )
    : hechas

  const unidadSel = unidades.find(u => u.instanciaId === seleccionada && enCampo(u)) ?? null

  function elegir(id: string | null) {
    if (llegando) return
    setAviso(null)
    if (ataque) {
      if (!blanco && id) elegirBlanco(id)
      return
    }
    if (actuaIA) return
    setSeleccionada(id)
  }

  /** Con un ataque abierto, tocar el mapa es elegir el blanco. */
  function elegirBlanco(id: string) {
    const u = unidades.find(x => x.instanciaId === id)
    if (!u || !atacante || !ctx || id === atacante.instanciaId) return
    if (u.bando === atacante.bando) {
      setAviso(`Primero cierra el ataque de ${nombreDe(atacante)}: elige un enemigo, o cancela.`)
      return
    }
    const motivo = motivoNoBlanco(atacante, u, ctx)
    if (motivo) setAviso(`${nombreDe(u)}: ${motivo}`)
    else despachar({ tipo: 'elegirBlanco', blancoId: id, estratagema: evasivos(partida, atacante, u) })
  }

  function atacar(u: UnidadEnMesa, conModo: 'disparo' | 'combate') {
    setAviso(null)
    despachar({ tipo: 'iniciarAtaque', atacanteId: u.instanciaId, modo: conModo })
  }

  function irA(id: string) {
    elegir(id)
    setDestacar(d => ({ id, n: (d?.n ?? 0) + 1 }))
  }

  /** Sin pestaña, vuelve a la última que miraste. */
  function consultar(en?: PestanaConsulta, id = ataque?.blancoId ?? ataque?.atacanteId ?? idIA ?? seleccionada) {
    if (en) setPestana(en)
    if (id) setConsultada(id)
    setLeyenda(false)
    setConsulta(true)
  }

  function siguientePendiente() {
    if (pendientes.length === 0) return
    const i = pendientes.findIndex(u => u.instanciaId === seleccionada)
    irA(pendientes[(i + 1) % pendientes.length].instanciaId)
  }

  function empezarLlegada(u: UnidadEnMesa) {
    const { ancho } = partida.mesa.medidas
    const defensor = (partida.preparacion.mision?.rolPropio ?? 'defensor') === 'defensor'
    const pos = sugerirInsercion(partida, u) ?? { x: ancho / 2, y: defensor ? u.radio : partida.mesa.medidas.alto - u.radio }
    setAviso(null)
    setLeyenda(false)
    setSeleccionada(null)
    setLlegando({ id: u.instanciaId, pos })
    setDestacar(d => ({ id: u.instanciaId, n: (d?.n ?? 0) + 1 }))
  }

  function confirmarLlegada() {
    if (!llegando || motivoLlegada) return
    despachar({
      tipo: 'moverUnidad',
      instanciaId: llegando.id,
      pos: llegando.pos,
      estado: { accion: 'llego', resumen: 'Llegó desde las reservas' },
    })
    setLlegando(null)
  }

  /** Huida desesperada (09.07): una tirada de riesgo por miniatura antes de mover. */
  function huir(u: UnidadEnMesa, fallos: number) {
    const her = resolverUnidad(u)!.stats.HER
    const pierde = fallos * danoPorRiesgo(u)
    const unidad = conPerdidas(u, her, pierde)
    const resumen = `Huida desesperada: ${pierde === 0 ? 'sin pérdidas' : `perdió ${pierde} ${pierde === 1 ? 'herida' : 'heridas'}`}`
    despachar({
      tipo: 'marcarEnFase',
      instanciaId: u.instanciaId,
      unidad,
      estado: enCampo(unidad) ? { accion: 'huye', resumen } : { accion: 'paso', resumen: 'Huyó y fue eliminada' },
    })
    setHuida(null)
  }

  // ── Acciones ────────────────────────────────────────────────────────────────
  function marcar(id: string, estado: EstadoUnidadFase) {
    setAviso(null)
    despachar({ tipo: 'marcarEnFase', instanciaId: id, estado, marca: MARCA_DE_ACCION[estado.accion] })
  }

  function alcanceDeMovimiento(id: string): number {
    if (accionIA?.id === id) return accionIA.alcance ?? 0
    const u = unidades.find(x => x.instanciaId === id)
    if (!u) return 0
    if (combate) return alcanceDeCombate(partida, id)
    const e = estadoFase[id]
    if (e?.accion === 'carga') return e.d6 ?? 0
    return movBase(u) + (e?.accion === 'avanza' ? e.d6 ?? 0 : 0)
  }

  /** Avisa si el camino pasa por terreno denso que la unidad no atraviesa. No lo impide:
   *  la escenografía real la ves tú. */
  function avisoDeTerreno(u: UnidadEnMesa, pos: Punto): string | null {
    const perfil = resolverUnidad(u)
    const densos = elementosDensos(terreno)
    if (atraviesaDenso(perfil) || !densos.some(d => cruza(u.pos, pos, anchoDePaso(u), d))) return null
    const alcance = alcanceDeMovimiento(u.instanciaId)
    if (puedeVolar(perfil) && distanciaEntrePuntos(u.pos, pos) + COSTE_VUELO <= alcance) {
      return 'Hay terreno denso en el camino: alza el vuelo, con 2" menos de movimiento.'
    }
    if (chocaConDenso(pos, anchoDePaso(u), densos)) {
      return 'Queda sobre terreno denso, y esta unidad no lo atraviesa. Revísalo en la mesa; puedes deshacer.'
    }
    const largo = rutasDesde(u.pos, anchoDePaso(u), { medidas: partida.mesa.medidas, densos })(pos)
    if (!Number.isFinite(largo)) return 'No hay paso hasta ahí sin cruzar terreno denso. Revísalo en la mesa; puedes deshacer.'
    const texto = `Tiene que rodear terreno denso: son unas ${largo.toFixed(1).replace('.', ',')}"`
    return largo <= alcance + 0.25 ? `${texto}, y le alcanza.` : `${texto} y mueve ${alcance}". Revísalo en la mesa; puedes deshacer.`
  }

  function mover(id: string, pos: Punto) {
    const u = unidades.find(x => x.instanciaId === id)
    if (!u) return
    if (llegando) {
      setLlegando({ id, pos })
      return
    }
    if (accionIA) {
      hechoIA(accionIA, pos)
      return
    }
    if (combate) {
      const motivo = motivoNoMueve(partida, u, pos)
      if (motivo) {
        setAviso(motivo)
        return
      }
      const largo = `${Math.round(distanciaEntrePuntos(u.pos, pos) * 10) / 10}"`.replace('.', ',')
      setAviso(avisoDeTerreno(u, pos))
      despachar({
        tipo: 'moverUnidad',
        instanciaId: id,
        pos,
        estado:
          paso === 'consolidar'
            ? { accion: 'consolido', resumen: `Consolidó ${largo}` }
            : { accion: 'agrupo', resumen: `Se agrupó ${largo}` },
      })
      return
    }
    const e = estadoFase[id]
    if (e?.accion !== 'huye' && u.marcas.includes('acobardada') && trabadaCon(u, unidades).length > 0) {
      setAviso('Está acobardada: solo puede salir con una Huida desesperada. Tócala y elige «Huida».')
      return
    }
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
          : e?.accion === 'huye'
            ? { accion: 'retrocedio', resumen: `${e.resumen}. Movió ${d}` }
          : trabadaCon(u, unidades).length > 0
            ? { accion: 'retrocedio', resumen: `Retrocedió ${d}` }
            : { accion: 'movio', resumen: `Movió ${d}` }
    setAviso(avisoDeTerreno(u, pos))
    despachar({ tipo: 'moverUnidad', instanciaId: id, pos, estado, marca: MARCA_DE_ACCION[estado.accion] })
    // Quien huye sin estar acobardada hace la tirada al terminar.
    if (e?.accion === 'huye' && !u.marcas.includes('acobardada')) setTirada({ id, para: 'liderazgo' })
  }

  function hechoIA(a: AccionIA, pos = a.hasta) {
    setAjustando(false)
    const { id: instanciaId, estado, marca, quitar, estratagema, cambios } = a
    if (a.unidad) despachar({ tipo: 'reanimarIA', unidad: a.unidad, estratagema })
    else despachar({ tipo: 'resolverIA', instanciaId, pos, estado, marca, quitar, estratagema, cambios })
  }

  function opcionesDe(u: UnidadEnMesa): Opcion[] {
    const id = u.instanciaId
    const e = estadoFase[id]
    if (!teToca || u.bando !== 'propio' || estaHecha(e) || !aptitudes.get(id)?.apta) return []
    switch (fase) {
      case 'mando':
        return [{ etiqueta: 'Tirar', hacer: () => setTirada({ id, para: 'liderazgo' }) }]
      case 'movimiento': {
        if (e?.accion === 'avanza') {
          return [{ etiqueta: 'Quieta', hacer: () => marcar(id, { accion: 'avanzo', d6: e.d6, resumen: 'Avanzó sin moverse' }) }]
        }
        const quieta = { etiqueta: 'Quieta', hacer: () => marcar(id, { accion: 'quieta', resumen: 'Se quedó quieta' }) }
        return trabadaCon(u, unidades).length > 0
          ? e?.accion === 'huye'
            ? [quieta]
            : [{ etiqueta: 'Huida', hacer: () => setHuida(id) }, quieta]
          : [{ etiqueta: 'Avanzar', hacer: () => setTirada({ id, para: 'avanzar' }) }, quieta]
      }
      case 'disparo':
        return [
          { etiqueta: 'Disparar', hacer: () => atacar(u, 'disparo') },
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
        if (puedeMoverEnCombate(partida, u)) {
          const resumen = paso === 'combatir' ? 'No combatió' : paso === 'agruparse' ? 'No se agrupó' : 'No consolidó'
          return [{ etiqueta: 'No mueve', hacer: () => marcar(id, { accion: 'paso', resumen }) }]
        }
        return [
          { etiqueta: 'Combatir', hacer: () => atacar(u, 'combate') },
          { etiqueta: 'Pasa', hacer: () => marcar(id, { accion: 'paso', resumen: 'No combatió' }) },
        ]
      case 'final':
        return []
    }
  }

  /** Tirada de liderazgo: 2D6 igual o mayor que su L (01.06 y 01.07). */
  function acobardamiento(u: UnidadEnMesa, total: number) {
    const paso = total >= parseInt(resolverUnidad(u)?.stats.LID ?? '7', 10)
    const previo = fase === 'movimiento' ? estadoFase[u.instanciaId] : undefined
    despachar({
      tipo: 'marcarEnFase',
      instanciaId: u.instanciaId,
      estado: { accion: previo?.accion ?? 'paso', resumen: `${previo?.resumen ? `${previo.resumen}. ` : ''}Sacó ${total}: ${paso ? 'no se acobarda' : 'queda acobardada. No controla objetivos ni puede recibir estratagemas'}` },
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
    if (combate && paso !== 'fin') {
      despachar({ tipo: 'siguientePaso' })
      return
    }
    // Al terminar tu movimiento la IA puede reaccionar, una sola vez.
    despachar({ tipo: !juego.evento && preventivos(partida) ? 'finMovimiento' : 'siguienteFase' })
  }

  // ── Textos ──────────────────────────────────────────────────────────────────
  const ayudaDe = (u: UnidadEnMesa): string | null => {
    if ((!tuTurno && !combate) || u.bando !== 'propio') return null
    const e = estadoFase[u.instanciaId]
    if (e?.accion === 'avanza') return `Avanza ${movBase(u)}" + ${e.d6} = ${alcanceDeMovimiento(u.instanciaId)}". Arrástrala.`
    if (e?.accion === 'huye') return `${e.resumen}. Arrástrala hasta ${movBase(u)}": puede pasar por encima de enemigos.`
    if (e?.accion === 'carga') return `Sacó ${e.d6}: arrástrala hasta quedar a 2" o menos del enemigo.`
    if (e && estaHecha(e)) return `${e.resumen ?? 'Ya actuó'}. Para cambiarlo, deshaz.`
    return aptitudes.get(u.instanciaId)?.texto ?? null
  }
  /** Se puede elegir ahora: en tu fase de mando, si queda alguna. */
  const faltaDoctrina =
    tuTurno && fase === 'mando' && usaDoctrinas(partida) && !doctrina && (juego.doctrinasUsadas?.length ?? 0) < DOCTRINAS_COMBATE.length
  const capitanes =
    tuTurno && fase === 'mando' ? conVision(partida).filter(u => !doctrinaDe?.[u.instanciaId]) : []
  const nombreDoctrina = DOCTRINAS_COMBATE.find(d => d.id === doctrina)?.nombre
  const directiva = tuTurno ? null : nombreDirectiva(plan)
  const responde = combate && paso === 'consolidar' && pendientes.some(u => !puedeMoverEnCombate(partida, u))
  /** Hay que combatir con todas las aptas (12.04): mientras quede una, no se sigue. */
  const debeCombatir = combate && pendientes.length > 0 && (paso === 'combatir' || responde)
  const guiaCombate = responde
    ? 'Una unidad tuya quedó trabada al consolidar la IA: le toca combatir ahora.'
    : paso === 'agruparse'
      ? 'Agruparse: acerca hasta 3" a las que quieras. Es opcional.'
      : paso === 'consolidar'
        ? 'Consolidar: hasta 3" hacia el enemigo o el objetivo cercano. Es opcional.'
        : paso === 'combatir' && pendientes.length > 0
          ? GUIA_FASE.combate.tuya
          : 'El combate terminó.'
  const guia = llegando && quienLlega
    ? `Arrastra ${nombreDe(quienLlega)} a donde llega y confirma.`
    : ataque && atacante
    ? blanco
      ? `Resuelve el ataque de ${nombreDe(atacante)} y ciérralo para seguir.`
      : blancos?.size
        ? `${ataque.resumenes.length > 0 ? 'Elige otro blanco para' : ataque.modo === 'disparo' ? 'Dispara' : 'Combate'} ${nombreDe(atacante)}: toca un enemigo marcado en rojo.`
        : `${nombreDe(atacante)} no tiene más blancos.`
    : actuaIA
      ? tuTurno
        ? combate
          ? paso === 'combatir'
            ? 'Le toca combatir a una unidad de la IA.'
            : 'Le toca a la IA.'
          : 'La IA responde con una estratagema.'
        : `Turno de la IA${directiva ? ` · Directiva: ${directiva}` : ''}.`
      : combate
        ? guiaCombate
      : tuTurno
        ? `${GUIA_FASE[fase][pendientes.length > 0 ? 'tuya' : 'vacia']}${tuTurno && nombreDoctrina && fase !== 'final' ? ` ${nombreDoctrina} activa.` : ''}`
        : fase === 'final'
          ? 'Suma los puntos de victoria de la IA en el marcador y pasa el turno.'
          : `La IA no tiene más que hacer en esta fase.${fase === 'mando' && directiva ? ` Directiva del turno: ${directiva}.` : ''}`

  const vivas = unidades.filter(estaViva)
  const enReservas = [...reservasDe(partida, 'propio'), ...reservasDe(partida, 'oponente')].filter(u => u.instanciaId !== enPuerta?.id)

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
          <span className={styles.fase}>{combate && NOMBRE_PASO[paso] ? `Combate: ${NOMBRE_PASO[paso]}` : NOMBRE_FASE[fase]}</span>
        </div>
        <button className={styles.puntos} onClick={() => setMarcador(true)} aria-label="Marcador">
          <span>
            PV {juego.pv.propio}–{juego.pv.oponente}
          </span>
          <span>
            PM {juego.pm.propio}–{juego.pm.oponente}
          </span>
        </button>
        <span className={styles.espacio} />
        <button
          className={styles.boton}
          disabled={!puedeDeshacer && !llegando}
          onClick={() => {
            setAviso(null)
            // Sin confirmar no hay nada en el historial: basta con soltarla.
            if (llegando) setLlegando(null)
            else despachar({ tipo: 'deshacer' })
          }}
          aria-label="Deshacer"
        >
          <Icono d={TRAZOS.deshacer} />
        </button>
        <button
          className={styles.boton}
          onClick={() => (consulta ? setConsulta(false) : consultar())}
          aria-label="Consultar"
          aria-expanded={consulta}
        >
          <Icono d={TRAZOS.consultar} />
        </button>
        <button className={styles.boton} onClick={() => { setConsulta(false); setLeyenda(v => !v) }} aria-label="Leyenda" aria-expanded={leyenda}>
          <Icono d={TRAZOS.leyenda} />
        </button>
        <button className={styles.boton} onClick={() => setEncuadrar(n => n + 1)} aria-label="Ver mesa entera">
          <Icono d={TRAZOS.encuadrar} />
        </button>
        <BotonPantallaCompleta className={styles.boton} />
      </header>

      <div className={styles.guia}>
        {!ataque && !llegando && pendientes.length > 0 && (
          <button className={styles.contador} onClick={siguientePendiente} aria-label="Ir a la siguiente unidad pendiente">
            {pendientes.length === 1 ? 'falta 1' : `faltan ${pendientes.length}`}
          </button>
        )}
        <span className={aviso ? styles.aviso : styles.texto} aria-live="polite">
          {aviso ?? guia}
        </span>
        {(faltaDoctrina || capitanes.length > 0) && !actuaIA && (
          <button className={styles.contador} onClick={() => setEligeDoctrina(true)}>
            Doctrina
          </button>
        )}
        {actuaIA || llegando || pasaSola || (debeCombatir && !ataque) ? null : !ataque ? (
          <button className={styles.siguiente} onClick={siguienteFase}>
            {fase === 'final' ? 'Pasar el turno' : combate && paso !== 'fin' ? 'Listo' : 'Siguiente fase'}
          </button>
        ) : (
          !blanco && (
            <button
              className={styles.siguiente}
              onClick={() => {
                setAviso(null)
                despachar({ tipo: 'terminarAtaque' })
              }}
            >
              {ataque.resumenes.length > 0 ? 'Cerrar ataque' : 'Cancelar'}
            </button>
          )
        )}
      </div>

      {enReservas.length > 0 && !llegando && (
        <div className={styles.reservas}>
          <span>Reservas:</span>
          {enReservas.map(u => {
            const lista = u.bando === 'propio' && fase === 'movimiento' && teToca && !ataque && puedeLlegar(partida, u)
            return u.bando === 'propio' ? (
              <button key={u.instanciaId} className={styles.reserva} disabled={!lista} onClick={() => empezarLlegada(u)}>
                {lista ? 'Traer ' : ''}
                {nombreDe(u)}
                {ultimaOportunidad(partida, u) && ' · última ronda para llegar'}
              </button>
            ) : (
              <span key={u.instanciaId} className={styles.reservaIA}>
                IA: {nombreDe(u)}
              </span>
            )
          })}
        </div>
      )}

      <div className={styles.mapa}>
        <MapaJuego
          unidades={enMapa}
          layout={partida.mesa}
          rolPropio={partida.preparacion.mision?.rolPropio ?? 'defensor'}
          asiento="abajo"
          girarSegunLado
          estiloFicha="icono"
          rejilla="arrastre"
          mostrarZonaToque={false}
          iman
          libre={llegando !== null || (ajustando && accionIA?.tipo === 'llegar')}
          insercion={
            quienLlega
              ? {
                  lejos: LEJOS_DEL_ENEMIGO,
                  banda: llegaRapido(partida, quienLlega) ? null : BANDA_DEL_BORDE,
                  contra: quienLlega.bando === 'propio' ? 'oponente' : 'propio',
                }
              : undefined
          }
          // Al cargar hay que pegarse; al mover, quedar justo fuera de la amenaza.
          distanciaIman={combate ? 0 : fase === 'carga' ? 1 : FUERA_DE_AMENAZA}
          ajusteFino
          radioToquePx={radioToquePx}
          seleccionada={llegando?.id ?? ataque?.atacanteId ?? accionIA?.id ?? seleccionada}
          destacar={destacar}
          encuadrarSenal={encuadrar}
          bloqueadas={bloqueadas}
          atenuadas={fueraDeFoco}
          blancos={blancoIA ? new Set([blancoIA.instanciaId]) : blancos}
          flechas={accionIA?.hasta && accionIA.tipo !== 'llegar' && !ajustando ? [{ id: accionIA.id, hasta: accionIA.hasta }] : undefined}
          movimientoDe={alcanceDeMovimiento}
          reveladas={reveladas}
          // El mapa no dibuja esto mientras arrastras ni con un movimiento por confirmar.
          sobreSeleccion={({ centro, radioPx, ancho, alto }) =>
            llegando && quienLlega ? (
              <TarjetaLlegada
                nombre={nombreDe(quienLlega)}
                motivo={motivoLlegada}
                rapido={llegaRapido(partida, quienLlega)}
                arriba={centro.y > alto / 2}
                onCancelar={() => setLlegando(null)}
                onConfirmar={confirmarLlegada}
              />
            ) : accionIA && actorIA && !leyenda ? (
              accionIA.tipo !== 'atacar' && (
                <TarjetaIA
                  key={claveAccion}
                  accion={accionIA}
                  unidad={actorIA}
                  arriba={centro.y > alto / 2}
                  ajustando={ajustando}
                  onAjustar={setAjustando}
                  onHecho={() => hechoIA(accionIA)}
                />
              )
            ) : unidadSel && !leyenda && !ataque ? (
              <>
                <Radial opciones={opcionesDe(unidadSel)} centro={centro} radioPx={radioPx} ancho={ancho} />
                <PanelUnidad
                  unidad={unidadSel}
                  unidades={vivas}
                  vista={reglas}
                  ayuda={ayudaDe(unidadSel)}
                  // En la mitad contraria a la ficha, para no taparla.
                  arriba={centro.y > alto / 2}
                  onVerFicha={() => consultar('unidad', unidadSel.instanciaId)}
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
        {ataque && atacante && blanco && ctx && (
          <PanelAtaque
            key={`${atacante.instanciaId}-${blanco.instanciaId}-${ataque.resumenes.length}`}
            atacante={atacante}
            blanco={blanco}
            ctx={ctx}
            recorrido={juego.recorrido?.[atacante.instanciaId] ?? 0}
            recordar={vigentesEn(partida, atacante.instanciaId)}
            evasiva={enVigor(partida, 'protocolosEvasivos', blanco.instanciaId)}
            usadas={ataque.usadas}
            recordadas={juego.armasDe?.[`${atacante.instanciaId}:${ataque.modo}`]}
            onCambiarBlanco={() => despachar({ tipo: 'elegirBlanco', blancoId: null })}
            onCerrar={r => {
              const armas = armasDe(resolverUnidad(atacante)!, ataque.modo)
              despachar({
                tipo: 'resolverAtaque',
                ...r,
                unicas: armas.flatMap((a, i) => (esUnica(a) && r.usos[i] > 0 ? [`${atacante.instanciaId}:${i}`] : [])),
              })
            }}
          />
        )}
        {accionIA?.tipo === 'atacar' && actorIA && blancoIA && (
          <AtaqueIA
            key={`${claveAccion}-${blancoIA.instanciaId}`}
            accion={accionIA}
            atacante={actorIA}
            blanco={blancoIA}
            ctx={{ ...reglas, modo: accionIA.modo! }}
            recorrido={juego.recorrido?.[actorIA.instanciaId] ?? 0}
            recordar={vigentesEn(partida, blancoIA.instanciaId)}
            onEstratagema={() => consultar('estratagemas')}
            onNoLoVe={() =>
              despachar({
                tipo: 'fijarPlanOponente',
                plan: decidirIA(partida, plan, `${actorIA.instanciaId}:${blancoIA.instanciaId}`),
              })
            }
            onCerrar={r =>
              despachar({
                tipo: 'resolverIA',
                instanciaId: actorIA.instanciaId,
                estado: { ...accionIA.estado, resumen: `${combate ? 'Combatió' : 'Disparó'} · ${r.resumen}` },
                marca: accionIA.marca,
                cambios: [r.blanco],
                unicas: r.unicas,
                estratagema: accionIA.estratagema,
              })
            }
          />
        )}
        {consulta && (
          <Consultar
            partida={partida}
            pestana={pestana}
            unidadId={consultada}
            onPestana={setPestana}
            onUnidad={setConsultada}
            onUsar={(e, u) => {
              despachar({ tipo: 'usarEstratagema', uso: usoDe(partida, e, u) })
              setAviso(null)
              if (e.id === 'insercion-rapida') {
                setConsulta(false)
                empezarLlegada(u)
              }
            }}
            onCerrar={() => setConsulta(false)}
          />
        )}
        {leyenda && (
          <Leyenda
            unidades={unidades}
            seleccionada={seleccionada}
            onElegir={id => {
              // Con un ataque abierto, elegir en la lista también elige el blanco.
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
              ? `Tira 1D6 y súmalo a su movimiento de ${movBase(unidadTirada)}". ${
                  permisos(unidadTirada).cargarTrasAvanzar ? 'Aun así podrá cargar' : 'Este turno no podrá cargar'
                }, y ${permisos(unidadTirada).dispararTrasAvanzar ? 'podrá disparar con todo' : 'solo disparará con armas de Asalto'}.`
              : 'Tira 2D6: es la distancia máxima de la carga, y tiene que terminar a 2" o menos del enemigo.'
          }
          dados={tirada.para === 'avanzar' ? 1 : 2}
          onResultado={aplicarTirada}
          onCancelar={() => {
            // Tras una huida la tirada es obligatoria: cancelar deshace el movimiento.
            if (tirada.para === 'liderazgo' && fase === 'movimiento') despachar({ tipo: 'deshacer' })
            setTirada(null)
          }}
        />
      )}
      {unidadHuida && (
        <DialogoRiesgo
          titulo={`Huida desesperada · ${nombreDe(unidadHuida)}`}
          texto={`Tira 1D6 por miniatura: ${unidadHuida.miniaturas}. Por cada 1 o 2, la unidad sufre ${danoPorRiesgo(unidadHuida) === 1 ? '1 herida mortal' : '3 heridas mortales'}. Después mueve hasta ${movBase(unidadHuida)}" y puede pasar por encima de enemigos.`}
          dados={unidadHuida.miniaturas}
          onResultado={fallos => huir(unidadHuida, fallos)}
          onCancelar={() => setHuida(null)}
        />
      )}
      {eligeDoctrina && (
        <DialogoDoctrina
          ejercito={faltaDoctrina}
          usadas={juego.doctrinasUsadas ?? []}
          capitanes={capitanes.map(u => ({ id: u.instanciaId, nombre: nombreDe(u) }))}
          tenientes={conSemicompania(partida)
            .filter(u => !doctrinaDe?.[u.instanciaId])
            .map(u => ({ id: u.instanciaId, nombre: nombreDe(u) }))}
          onElegir={(id, para) => {
            despachar({ tipo: 'elegirDoctrina', doctrina: id, para })
            setEligeDoctrina(false)
          }}
          onCerrar={() => setEligeDoctrina(false)}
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
