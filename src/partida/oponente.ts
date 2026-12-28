import type { RolIA } from '../types'
import type { Fase, MarcaEstado, ObjetivoMesa, Pulgadas, Punto, Terreno, UnidadEnMesa } from '../types/tablero'
import { DIRECTIVAS_MOVIMIENTO, PRIORIDADES_BLANCO } from '../data/ia/necrones'
import { terrenoDePiezas } from '../data/tablero/footprints'
import type { Contexto, ModoAtaque } from '../engine/ataque'
import { armasDe, blancosDe, calcular, conPerdidas, danoPorRiesgo, enCampo, laVe, motivoNoArma, seRefugia, tirarRiesgo, trabadaCon, usosPorDefecto } from '../engine/ataque'
import {
  FUERA_DE_AMENAZA,
  aSegmento,
  controlObjetivo,
  distancia,
  distanciaAPunto,
  enObjetivo,
  faltaParaObjetivo,
  parteEnObjetivo,
  distanciaEntrePuntos,
  enCobertura,
  movimiento,
  puntoEnPoligono,
} from '../engine/geometria'
import { heridasMaximas, heridasTotales, reanimar } from '../engine/heridas'
import { ocDe } from '../engine/adjuntas'
import { resolverUnidad } from '../engine/informe'
import type { Ruta } from '../engine/rutas'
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
import {
  enObjetivoSuyo,
  objetivosAlAlcance,
  gastarOrbe,
  puedeReanimar,
  tieneOrbe,
  puedeUsar,
  tieneClave,
  tirarReanimacion,
} from './estratagemasIA'
import { alcanceDeCombate, modoConsolidar, motivoNoMueve, pasoDe, puedeCombatir, puedeMoverEnCombate, quienActua } from './combate'
import { aMitadDeEfectivos, aptitud, estaHecha } from './fases'
import { permisosDe } from './permisos'
import { reveladasEn } from './reducer'
import { llegaRapido, puedeLlegar, reservasDe, sugerirInsercion } from './reservas'
import { rolDeUnidad } from './sugerencia'
import type { EstadoUnidadFase, EstratagemaUsada, Partida } from './tipos'
import { zonaDe } from './zonas'

// ─── Oponente local ──────────────────────────────────────────────────────────
//
// Decide la siguiente acción de la IA con las directivas D6 de src/data/ia/necrones.ts
// y la geometría del motor: sin red y al instante. Una acción a la vez, mirando la mesa
// como está, así un ajuste del jugador cuenta para la siguiente.
//
// Tira dados, así que no se llama al dibujar: el resultado se guarda en
// `oponente.plan` y vale mientras no cambie `claveIA`.

export interface AccionIA {
  id: string
  tipo: 'liderazgo' | 'mover' | 'llegar' | 'quieta' | 'cargar' | 'atacar' | 'reanimar'
  texto: string
  porque: string
  /** Destino, si mueve. */
  hasta?: Punto
  /** Hasta dónde puede moverse, para ajustar a mano. */
  alcance?: Pulgadas
  blancoId?: string
  modo?: ModoAtaque
  /** Cómo queda la unidad al terminar. En un ataque lo completa el resultado. */
  estado: EstadoUnidadFase
  marca?: MarcaEstado
  quitar?: MarcaEstado
  /** La que gasta con esta acción. */
  estratagema?: EstratagemaUsada
  /** Dispara con disparos repentinos (15.09). */
  repentino?: boolean
  /** Unidades que cambiaron por heridas. */
  cambios?: UnidadEnMesa[]
  /** Cómo queda tras reanimar. */
  unidad?: UnidadEnMesa
}

export interface PlanIA {
  clave: string
  /** Directiva del turno (1–6), y la de cada grupo si salió «Protocolo dividido». */
  directiva?: number
  grupos?: { asalto: number; resto: number }
  /** Blanco común, si salió «Fuego concentrado». */
  fuego?: string
  /** Blancos que el jugador dijo que no se ven en la mesa, como `atacante:blanco`. */
  descartados?: string[]
  /** null: la IA no tiene nada más que hacer en esta fase. */
  accion: AccionIA | null
}

const d6 = () => 1 + Math.floor(Math.random() * 6)
const nombre = (u: UnidadEnMesa) => resolverUnidad(u)?.nombre ?? u.unidadId
const coma = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
const rolDe = (u: UnidadEnMesa): RolIA => {
  const p = resolverUnidad(u)
  return p ? rolDeUnidad(p) : 'linea'
}

function claveCombate(p: Partida) {
  if (p.juego.fase !== 'combate') return []
  const c = pasoDe(p)
  return [c.paso, c.lado, c.combatieron.length, c.replica.length, c.aLaCarrera ?? '']
}

/** Cambia cada vez que alguien actúa: indica que hay que decidir de nuevo. */
export function claveIA(p: Partida): string {
  const { ronda, turnoDe, fase, estadoFase } = p.juego
  return [ronda, turnoDe, fase, Object.values(estadoFase).filter(estaHecha).length, p.juego.reanimadas?.length ?? 0, p.juego.evento?.tipo ?? '', ...claveCombate(p)].join('-')
}

/** ¿Le toca actuar a la IA? */
export function tocaIA(p: Partida): boolean {
  if (p.juego.ataque) return false
  if (p.juego.fase === 'combate') {
    return quienActua(p) === 'oponente' || !!contraofensiva(p) || (pasoDe(p).paso === 'fin' && !!(servidumbre(p) || orbe(p)))
  }
  return p.juego.turnoDe === 'oponente' || !!reaccionDeDisparo(p) || !!drenaje(p)
}

// ─── Estratagemas ────────────────────────────────────────────────────────────
//
// Cada función dice, sin tirar dados, si la IA la usaría ahora y sobre quién.

interface Uso {
  u: UnidadEnMesa
  estratagema: EstratagemaUsada
}

function primerUso(p: Partida, id: Parameters<typeof puedeUsar>[1], lista: UnidadEnMesa[]): Uso | null {
  for (const u of lista) {
    const estratagema = puedeUsar(p, id, u)
    if (estratagema) return { u, estratagema }
  }
  return null
}

/** Te queda otra unidad que cargó: se adelanta con una suya. Sin eso ya le toca igual. */
function contraofensiva(p: Partida): Uso | null {
  if (p.juego.turnoDe !== 'propio' || p.juego.fase !== 'combate' || pasoDe(p).paso !== 'combatir' || pasoDe(p).aLaCarrera) return null
  const ultimoId = Object.keys(p.juego.estadoFase).pop()
  if (p.mesa.unidades.find(u => u.instanciaId === ultimoId)?.bando !== 'propio') return null
  const aptas = p.mesa.unidades.filter(u => puedeCombatir(u, p))
  if (!aptas.some(u => u.bando === 'propio' && u.marcas.includes('ha_cargado'))) return null
  const suyas = aptas
    .filter(u => u.bando === 'oponente' && trabadaCon(u, p.mesa.unidades).length > 0 && ['asalto', 'linea', 'mando'].includes(rolDe(u)))
    .sort((a, b) => ORDEN.indexOf(rolDe(a)) - ORDEN.indexOf(rolDe(b)))
  return primerUso(p, 'contraofensiva', suyas)
}

const masDanada = (p: Partida) =>
  p.mesa.unidades
    .filter(u => puedeReanimar(u) && !p.juego.reanimadas?.includes(u.instanciaId))
    .sort((a, b) => a.miniaturas / (a.miniaturasIniciales ?? a.miniaturas) - b.miniaturas / (b.miniaturasIniciales ?? b.miniaturas))

/** Servidumbre Eterna: reanima al final de su fase de combate. */
function servidumbre(p: Partida): Uso | null {
  if (p.juego.turnoDe !== 'oponente' || p.juego.fase !== 'combate') return null
  return primerUso(p, 'servidumbreEterna', masDanada(p).filter(u => !tieneClave(u, 'Monstruo') && enObjetivoSuyo(p, u)))
}

/** Orbe de resurrección, si faltan más heridas que las que saca en promedio. */
function orbe(p: Partida): UnidadEnMesa | undefined {
  return masDanada(p).find(u => {
    const { HER } = resolverUnidad(u)!.stats
    return tieneOrbe(p, u) && heridasMaximas(u, HER) - heridasTotales(u, HER) >= 4
  })
}

/** Drenaje de Potencialidades: reanima en tu fase de mando. */
function drenaje(p: Partida): Uso | null {
  if (p.juego.turnoDe !== 'propio' || p.juego.fase !== 'mando') return null
  return primerUso(p, 'drenajePotencialidades', masDanada(p).filter(u => objetivosAlAlcance(p, u).length > 0))
}

/** Con disparos repentinos solo se llega a 24". */
function blancosRepentinos(p: Partida, u: UnidadEnMesa): UnidadEnMesa[] {
  return blancosDe(u, contextoDe(p)).filter(b => distancia(u, b) <= 24)
}

const contextoDe = (p: Partida): Contexto => ({
  modo: 'disparo',
  unidades: p.mesa.unidades,
  terreno: terrenoDePiezas(p.mesa.piezas),
  unicas: p.juego.unicas ?? [],
  permisos: permisosDe(p),
  reveladas: reveladasEn(p),
})

function dadosDeDisparo(p: Partida, u: UnidadEnMesa, b: UnidadEnMesa): number {
  const ctx = contextoDe(p)
  const perfil = resolverUnidad(u)!
  const puede = armasDe(perfil, 'disparo').map((_, i) => motivoNoArma(u, b, i, ctx) === null)
  return usosPorDefecto(perfil, 'disparo', puede, u.miniaturas).reduce(
    (s, n, i) => s + (n > 0 ? calcular(u, b, i, n, ctx, { cobertura: false, recorrido: 0 }).fijos : 0),
    0
  )
}

/** Dispara en tu turno: Nanosaturación contra quien le disparó, o Disparos preventivos al
 *  terminar tu movimiento. */
function reaccionDeDisparo(p: Partida): (Uso & { blanco: UnidadEnMesa }) | null {
  const e = p.juego.evento
  if (!e || p.juego.turnoDe !== 'propio') return null
  const suyas = p.mesa.unidades.filter(u => u.bando === 'oponente' && enCampo(u))
  if (e.tipo === 'disparo') {
    for (const u of suyas.filter(x => e.blancos.includes(x.instanciaId) && tieneClave(x, 'Guerreros Necrones'))) {
      const blanco = blancosRepentinos(p, u).find(b => b.instanciaId === e.atacanteId)
      const estratagema = blanco && puedeUsar(p, 'nanosaturacion', u)
      if (blanco && estratagema) return { u, blanco, estratagema }
    }
    return null
  }
  return preventivos(p)
}

/** Solo impacta con 6: espera a tener 10 dados o más, y otro PM para lo que venga. */
export function preventivos(p: Partida): (Uso & { blanco: UnidadEnMesa }) | null {
  if (p.juego.turnoDe !== 'propio' || p.juego.fase !== 'movimiento' || p.juego.pm.oponente < 2) return null
  const opciones = p.mesa.unidades
    .filter(u => u.bando === 'oponente' && enCampo(u) && trabadaCon(u, p.mesa.unidades).length === 0)
    .flatMap(u => blancosRepentinos(p, u).map(blanco => ({ u, blanco, dados: dadosDeDisparo(p, u, blanco) })))
    .filter(o => o.dados >= 10)
    .sort((a, b) => b.dados - a.dados)
  for (const { u, blanco } of opciones) {
    const estratagema = puedeUsar(p, 'disparos-preventivos', u)
    if (estratagema) return { u, blanco, estratagema }
  }
  return null
}

/** Protocolos Evasivos, si le apuntas a una MONTADA con algo más fuerte que su Resistencia. */
export function evasivos(p: Partida, atacante: UnidadEnMesa, blanco: UnidadEnMesa): EstratagemaUsada | undefined {
  if (p.juego.fase !== 'disparo' || !tieneClave(blanco, 'Montada')) return undefined
  const perfil = resolverUnidad(atacante)
  const res = resolverUnidad(blanco)?.stats.RES ?? 0
  if (!perfil?.distancia.some((a, i) => a.F > res && motivoNoArma(atacante, blanco, i, contextoDe(p)) === null)) return undefined
  return puedeUsar(p, 'protocolosEvasivos', blanco) ?? undefined
}

function accionReanimar(p: Partida, u: UnidadEnMesa, estratagema?: EstratagemaUsada, conOrbe = false): AccionIA {
  const extra = estratagema?.id === 'drenajePotencialidades' && tieneClave(u, 'Criptecnólogo') ? 1 : 0
  const { total, detalle } = tirarReanimacion(p, u, extra, conOrbe ? 6 : 3)
  const her = resolverUnidad(u)!.stats.HER
  const unidad = reanimar(conOrbe ? gastarOrbe(p, u) : u, her, total)
  const vuelven = unidad.miniaturas - u.miniaturas
  const recupera = heridasTotales(unidad, her) - heridasTotales(u, her)
  const heridas = `Reanima ${recupera} ${recupera === 1 ? 'herida' : 'heridas'}`
  return {
    id: u.instanciaId,
    tipo: 'reanimar',
    texto: vuelven > 0 ? `${heridas}: devuelve ${vuelven} ${vuelven === 1 ? 'miniatura' : 'miniaturas'} a la mesa` : heridas,
    porque:
      `${conOrbe ? 'Orbe de resurrección, una vez por batalla' : 'Protocolos de reanimación'}: sacó ${detalle}. Primero cura a la miniatura herida y después devuelve eliminadas, ` +
      `sin pasar de ${u.miniaturasIniciales ?? u.miniaturas}. Las que vuelven van en coherencia con su unidad.`,
    estado: { accion: 'paso' },
    unidad,
    estratagema,
  }
}

function accionRepentina(r: Uso & { blanco: UnidadEnMesa }): AccionIA {
  return {
    id: r.u.instanciaId,
    tipo: 'atacar',
    modo: 'disparo',
    repentino: true,
    blancoId: r.blanco.instanciaId,
    texto: `Dispara a ${nombre(r.blanco)}, impactando solo con 6`,
    porque: `${r.estratagema.nombre}: ${r.estratagema.efecto}`,
    estado: { accion: 'disparo' },
    estratagema: r.estratagema,
  }
}

// ─── Movimiento ──────────────────────────────────────────────────────────────

interface Mesa {
  p: Partida
  unidades: UnidadEnMesa[]
  terreno: Terreno[]
  ctx: Omit<Contexto, 'modo'>
}

/** ¿Puede la unidad quedar ahí? No revisa el camino ni la zona de amenaza. */
function cabe(u: UnidadEnMesa, c: Punto, m: Mesa): boolean {
  const { ancho, alto } = m.p.mesa.medidas
  if (c.x < u.radio || c.y < u.radio || c.x > ancho - u.radio || c.y > alto - u.radio) return false
  if (!atraviesaDenso(resolverUnidad(u)) && chocaConDenso(c, anchoDePaso(u), elementosDensos(m.terreno))) return false
  return m.unidades.every(
    o => o.instanciaId === u.instanciaId || !enCampo(o) || distanciaEntrePuntos(c, o.pos) >= u.radio + o.radio
  )
}

/** Lo que le cuesta llegar a cada punto: en línea recta sin atravesar enemigos, rodeando
 *  el terreno denso si no puede cruzarlo, o volando por encima con 2" menos. */
function rutaDe(u: UnidadEnMesa, m: Mesa, tope?: Pulgadas): Ruta {
  const perfil = resolverUnidad(u)
  const enemigos = m.unidades.filter(o => o.bando !== u.bando && enCampo(o))
  const recta: Ruta = c =>
    enemigos.every(o => aSegmento(o.pos, u.pos, c) >= u.radio + o.radio) ? distanciaEntrePuntos(u.pos, c) : Infinity
  const densos = elementosDensos(m.terreno)
  if (atraviesaDenso(perfil) || densos.length === 0) return recta
  const porTierra = rutasDesde(u.pos, anchoDePaso(u), { medidas: m.p.mesa.medidas, densos, otras: enemigos, tope })
  if (!puedeVolar(perfil)) return porTierra
  return c => Math.min(porTierra(c), distanciaEntrePuntos(u.pos, c) + COSTE_VUELO)
}

/** Cómo esquiva el terreno denso para llegar ahí, para explicárselo al jugador. */
function rodeo(u: UnidadEnMesa, c: Punto, m: Mesa): string {
  const perfil = resolverUnidad(u)
  if (atraviesaDenso(perfil)) return ''
  if (!elementosDensos(m.terreno).some(d => cruza(u.pos, c, anchoDePaso(u), d))) return ''
  const d = rutaDe(u, m)(c)
  if (puedeVolar(perfil) && Math.abs(d - distanciaEntrePuntos(u.pos, c) - COSTE_VUELO) < 0.01) {
    return ' Alza el vuelo sobre el terreno denso, con 2" menos de movimiento.'
  }
  return ` Rodea el terreno denso: recorre ${coma(d)}".`
}

/** La posición alcanzable con menor `costo`. Prueba de media en media pulgada. */
function mejorPosicion(u: UnidadEnMesa, alcance: Pulgadas, m: Mesa, costo: (en: UnidadEnMesa) => number, sobreEnemigos = false): Punto {
  const ruta = rutaDe(u, sobreEnemigos ? { ...m, unidades: m.unidades.filter(x => x.bando === u.bando) } : m, alcance)
  let mejor = { pos: u.pos, costo: trabadaCon(u, m.unidades).length > 0 ? Infinity : costo(u) }
  for (let r = 0.5; r <= alcance + 1e-6; r += 0.5) {
    for (let k = 0; k < 36; k++) {
      const a = (k * Math.PI) / 18
      const pos = { x: u.pos.x + Math.cos(a) * r, y: u.pos.y + Math.sin(a) * r }
      if (!cabe(u, pos, m) || ruta(pos) > alcance + 1e-6) continue
      const en = { ...u, pos }
      if (m.unidades.some(e => e.bando !== u.bando && enCampo(e) && distancia(en, e) < FUERA_DE_AMENAZA)) continue
      // A igual resultado, la que mueve menos.
      const v = costo(en) + r * 0.01
      if (v < mejor.costo - 1e-9) mejor = { pos, costo: v }
    }
  }
  return mejor.pos
}

interface Meta {
  /** Menor es mejor. */
  costo: (en: UnidadEnMesa) => number
  /** Lo que falta para llegar, en pulgadas: decide si conviene avanzar. */
  falta: (en: UnidadEnMesa) => number
  texto: string
  porque: string
}

function directivaDe(rol: RolIA, plan: PlanIA): number {
  const d = plan.directiva ?? 1
  if (d !== 6) return d
  if (rol === 'soporte') return 1
  const g = rol === 'asalto' ? plan.grupos?.asalto : plan.grupos?.resto
  return (g ?? 1) <= 3 ? 3 : 2
}

function masCercana(u: UnidadEnMesa, lista: UnidadEnMesa[]): UnidadEnMesa | undefined {
  return [...lista].sort((a, b) => distancia(u, a) - distancia(u, b) || b.miniaturas - a.miniaturas)[0]
}

/** Traduce la directiva del turno a una meta concreta para la unidad. */
function metaDe(u: UnidadEnMesa, plan: PlanIA, m: Mesa): Meta | null {
  const rol = rolDe(u)
  const n = directivaDe(rol, plan)
  const dir = DIRECTIVAS_MOVIMIENTO.find(d => d.roll === n)!
  const excepcion = dir.excepciones.find(e => e.rol === rol)
  const porque = `Directiva ${dir.nombre}. ${excepcion ? excepcion.entonces : dir.reglaGeneral}`
  const enemigos = m.unidades.filter(e => e.bando !== u.bando && enCampo(e))
  const visibles = enemigos.filter(e => laVe(u, e, m.ctx))
  const perfil = resolverUnidad(u)
  const cobertura = (en: UnidadEnMesa) => (seRefugia(perfil) && enCobertura(en, m.terreno) ? 0 : 1)
  /** Lo que falta hasta un círculo. Quien rodea el terreno lo mide por el camino, para no
   *  quedar pegado detrás de una ruina. */
  const hastaCirculo = (pos: Punto, radio: Pulgadas): ((en: UnidadEnMesa) => Pulgadas) => {
    const recta = (en: UnidadEnMesa) => Math.max(0, distanciaEntrePuntos(en.pos, pos) - radio - en.radio)
    const densos = elementosDensos(m.terreno)
    if (atraviesaDenso(perfil) || puedeVolar(perfil) || densos.length === 0) return recta
    const ruta = rutasDesde(pos, anchoDePaso(u), { medidas: m.p.mesa.medidas, densos })
    return en => {
      const d = ruta(en.pos)
      return Number.isFinite(d) ? Math.max(0, d - radio - en.radio) : recta(en) + 60
    }
  }

  const haciaEnemigo = (e: UnidadEnMesa | undefined): Meta | null => {
    if (!e) return null
    const d = hastaCirculo(e.pos, e.radio)
    return {
      costo: en => d(en) + cobertura(en) * 0.3,
      falta: en => d(en) - FUERA_DE_AMENAZA,
      texto: `Se acerca a ${nombre(e)}`,
      porque,
    }
  }

  const haciaObjetivo = (o: ObjetivoMesa | undefined): Meta | null => {
    if (!o) return null
    const porCamino = hastaCirculo(o.pos, 0)
    const recto = atraviesaDenso(perfil) || puedeVolar(perfil)
    const d = (en: UnidadEnMesa) => {
      const falta = faltaParaObjetivo(en, o, m.terreno)
      return falta === 0 || recto ? falta : Math.max(falta, porCamino(en))
    }
    return {
      // Una vez en él, que entre la mayor parte de la unidad: solo esa controla.
      costo: en => d(en) + (1 - parteEnObjetivo(en, o, m.terreno)) * 3 + cobertura(en) * 0.5,
      falta: d,
      texto: 'Va hacia un objetivo',
      porque,
    }
  }

  const junto = (): Meta | null => {
    const a = masCercana(u, m.unidades.filter(x => x !== u && x.bando === u.bando && enCampo(x) && ['linea', 'mando'].includes(rolDe(x))))
    return a
      ? {
          costo: en => Math.max(1, distancia(en, a)) + cobertura(en) * 0.3,
          falta: en => distancia(en, a) - 1,
          texto: `Se queda junto a ${nombre(a)}`,
          porque,
        }
      : null
  }

  /** Quedar a tiro de alguien, idealmente a cubierto. */
  const aTiro = (minima: Pulgadas): Meta | null => {
    const cerca = masCercana(u, enemigos)
    if (!cerca) return null
    return {
      costo: en => {
        const blancos = blancosDe(en, { ...m.ctx, unidades: m.unidades.map(x => (x.instanciaId === en.instanciaId ? en : x)), modo: 'disparo' })
        const d = Math.min(...enemigos.map(e => distancia(en, e)))
        return (blancos.length > 0 ? 0 : 20 + distancia(en, cerca)) + Math.max(0, minima - d) * 2 + cobertura(en) * 2
      },
      falta: () => 0,
      texto: 'Busca una posición de tiro',
      porque,
    }
  }

  const ordenados = [...m.p.mesa.objetivos].sort(
    (a, b) =>
      faltaParaObjetivo(u, a, m.terreno) - faltaParaObjetivo(u, b, m.terreno) || distanciaAPunto(u, a.pos) - distanciaAPunto(u, b.pos)
  )
  const control = (o: ObjetivoMesa) => controlObjetivo(o, m.unidades.filter(enCampo), ocDe, m.terreno)

  if (rol === 'soporte' && [1, 2, 5].includes(n)) return junto()
  if (rol === 'asalto' && [1, 2, 3].includes(n)) return haciaEnemigo(masCercana(u, enemigos))

  switch (n) {
    case 1:
      return haciaObjetivo(
        ordenados.find(o => control(o).controlaA !== u.bando) ??
          [...ordenados].sort((a, b) => control(a).propio - control(b).propio)[0]
      )
    case 2:
      return rol === 'disparo' ? aTiro(18) : haciaEnemigo(masCercana(u, visibles.length > 0 ? visibles : enemigos))
    case 3: {
      if (rol === 'disparo') return aTiro(0)
      return haciaObjetivo(ordenados[0])
    }
    case 4: {
      if (rol === 'asalto' && perfil && !aMitadDeEfectivos(u, perfil)) return haciaEnemigo(masCercana(u, enemigos))
      if (rol === 'disparo') return aTiro(12)
      return replegarse(u, m, porque)
    }
    default: {
      const lista = visibles.length > 0 ? visibles : enemigos
      return haciaEnemigo([...lista].sort((a, b) => b.miniaturas - a.miniaturas || distancia(u, a) - distancia(u, b))[0])
    }
  }
}

function replegarse(u: UnidadEnMesa, m: Mesa, porque: string): Meta | null {
  const zona = zonaDe(m.p, u.bando)?.poligono
  if (!zona) return null
  const centro = { x: zona.reduce((s, q) => s + q.x, 0) / zona.length, y: zona.reduce((s, q) => s + q.y, 0) / zona.length }
  const lejos = (en: UnidadEnMesa) => (puntoEnPoligono(en.pos, zona) ? 0 : distanciaEntrePuntos(en.pos, centro))
  return {
    costo: en => lejos(en) + (seRefugia(resolverUnidad(u)) && enCobertura(en, m.terreno) ? 0 : 3),
    falta: () => 0,
    texto: 'Se repliega hacia su zona',
    porque,
  }
}

const ORDEN: RolIA[] = ['asalto', 'linea', 'disparo', 'mando', 'soporte']

/** Huida desesperada (09.07): pasa por encima de enemigos, con una tirada de riesgo por
 *  miniatura. Null si no hay dónde terminar o si arriesga la mitad de lo que le queda. */
function huir(u: UnidadEnMesa, mov: Pulgadas, m: Mesa, meta: Meta | null): AccionIA | null {
  const perfil = resolverUnidad(u)
  if (!perfil || !meta) return null
  const porFallo = danoPorRiesgo(u)
  if ((u.miniaturas / 3) * porFallo * 2 > heridasTotales(u, perfil.stats.HER)) return null
  const hasta = mejorPosicion(u, mov, m, meta.costo, true)
  if (hasta === u.pos) return null

  const acobardada = u.marcas.includes('acobardada')
  const fallos = tirarRiesgo(u.miniaturas)
  const queda = conPerdidas(u, perfil.stats.HER, fallos * porFallo)
  const perdidas = heridasTotales(u, perfil.stats.HER) - heridasTotales(queda, perfil.stats.HER)
  const pierde =
    fallos === 0
      ? 'supera las tiradas de riesgo'
      : `falla ${fallos} ${fallos === 1 ? 'tirada' : 'tiradas'} de riesgo y pierde ${perdidas} ${perdidas === 1 ? 'herida' : 'heridas'}`
  const porque = `${acobardada ? 'Está trabada y acobardada: solo puede salir así.' : 'No tiene por dónde retroceder sin pasar por encima.'} Tira 1D6 por miniatura: con 1-2 sufre ${porFallo === 1 ? '1 herida mortal' : '3 heridas mortales'}. Este turno no dispara ni carga.`
  if (!enCampo(queda)) {
    return { id: u.instanciaId, tipo: 'quieta', texto: `Huida desesperada: ${pierde}. Es eliminada`, porque, cambios: [queda], estado: { accion: 'paso', resumen: 'Huyó y fue eliminada' } }
  }
  // Tras huir, si no estaba acobardada, hace la tirada.
  const total = acobardada ? 0 : d6() + d6()
  const cae = !acobardada && total < parseInt(perfil.stats.LID, 10)
  const tirada = acobardada ? '' : ` Después saca ${total} en su acobardamiento${cae ? ' y queda acobardada' : ' y lo supera'}.`
  return {
    id: u.instanciaId,
    tipo: 'mover',
    texto: `Huida desesperada: ${pierde}`,
    porque: porque + tirada,
    hasta,
    alcance: mov,
    cambios: [cae ? { ...queda, marcas: [...queda.marcas, 'acobardada'] } : queda],
    estado: { accion: 'retrocedio', resumen: `Huyó: ${pierde}${cae ? '. Quedó acobardada' : ''}` },
    marca: 'retrocedida',
  }
}

function llegar(u: UnidadEnMesa, m: Mesa): AccionIA | null {
  const hasta = sugerirInsercion(m.p, u)
  if (!hasta) return null
  return {
    id: u.instanciaId,
    tipo: 'llegar',
    texto: 'Llega desde las reservas',
    porque: `${
      llegaRapido(m.p, u)
        ? 'Con Despliegue rápido llega a cualquier punto a más de 8" de tus unidades'
        : 'Llega a 6" o menos de un borde y a más de 8" de tus unidades'
    }. ${rolDe(u) === 'asalto' ? 'Busca quedar cerca para cargar.' : 'Va por un objetivo que no controla.'} No mueve más este turno.`,
    hasta,
    estado: { accion: 'llego', resumen: 'Llegó desde las reservas' },
  }
}

function mover(u: UnidadEnMesa, plan: PlanIA, m: Mesa): AccionIA {
  const id = u.instanciaId
  const mov = movimiento(resolverUnidad(u)?.stats.MOV ?? '0')
  const quieta = (texto: string, porque: string): AccionIA => ({
    id,
    tipo: 'quieta',
    texto,
    porque,
    estado: { accion: 'quieta', resumen: 'Se quedó quieta' },
  })

  if (trabadaCon(u, m.unidades).length > 0) {
    if (['asalto', 'linea'].includes(rolDe(u))) {
      return quieta('Se queda trabada', 'Está trabada y le conviene seguir combatiendo.')
    }
    const porque = 'Está trabada y no es una unidad de combate: retrocede. Este turno no dispara ni carga.'
    const meta = replegarse(u, m, porque)
    const hasta = meta && !u.marcas.includes('acobardada') ? mejorPosicion(u, mov, m, meta.costo) : u.pos
    if (hasta === u.pos) return huir(u, mov, m, meta) ?? quieta('Se queda trabada', 'No tiene por dónde salir, o huir le costaría demasiado.')
    return {
      id,
      tipo: 'mover',
      texto: 'Retrocede',
      porque: porque + rodeo(u, hasta, m),
      hasta,
      alcance: mov,
      estado: { accion: 'retrocedio', resumen: 'Retrocedió' },
      marca: 'retrocedida',
    }
  }

  const meta = metaDe(u, plan, m)
  if (!meta) return quieta('Se queda quieta', 'No tiene hacia dónde ir con la directiva de este turno.')
  let hasta = mejorPosicion(u, mov, m, meta.costo)
  const en = { ...u, pos: hasta }

  // Avanza solo si moviendo normal no dispara ni queda a distancia de carga.
  const unidades = m.unidades.map(x => (x.instanciaId === id ? en : x))
  const sirve =
    blancosDe(en, { ...m.ctx, unidades, modo: 'disparo' }).length > 0 ||
    (rolDe(u) === 'asalto' && unidades.some(e => e.bando !== u.bando && enCampo(e) && distancia(en, e) <= 12))
  if (!sirve && meta.falta(en) > 1) {
    const dado = d6()
    hasta = mejorPosicion(u, mov + dado, m, meta.costo)
    return {
      id,
      tipo: 'mover',
      texto: `${meta.texto}, avanzando`,
      porque: `${meta.porque} Avanza (sacó ${dado}: ${mov}" + ${dado} = ${mov + dado}") porque todavía no alcanza a nadie.${rodeo(u, hasta, m)}`,
      hasta,
      alcance: mov + dado,
      estado: { accion: 'avanzo', d6: dado, resumen: 'Avanzó' },
      marca: 'avanzada',
    }
  }
  if (distanciaEntrePuntos(u.pos, hasta) < 0.5) return quieta('Se queda quieta', `Ya está donde le conviene. ${meta.porque}`)
  return {
    id,
    tipo: 'mover',
    texto: meta.texto,
    porque: meta.porque + rodeo(u, hasta, m),
    hasta,
    alcance: mov,
    estado: { accion: 'movio', resumen: 'Movió' },
  }
}

// ─── Disparo ─────────────────────────────────────────────────────────────────

function elegirBlanco(u: UnidadEnMesa, blancos: UnidadEnMesa[], tirada: number, m: Mesa): UnidadEnMesa {
  const cerca = (a: UnidadEnMesa, b: UnidadEnMesa) => distancia(u, a) - distancia(u, b)
  const masMinis = (a: UnidadEnMesa, b: UnidadEnMesa) => b.miniaturas - a.miniaturas
  const heridas = (x: UnidadEnMesa) => heridasTotales(x, resolverUnidad(x)?.stats.HER ?? 1)
  const entera = (x: UnidadEnMesa) => heridas(x) >= heridasMaximas(x, resolverUnidad(x)?.stats.HER ?? 1)
  const orden = (f: (a: UnidadEnMesa, b: UnidadEnMesa) => number, lista = blancos) => [...lista].sort(f)[0]

  switch (tirada) {
    case 1:
      return orden((a, b) => cerca(a, b) || masMinis(a, b))
    case 3: {
      const encima = blancos.filter(x => m.p.mesa.objetivos.some(o => enObjetivo(x, o, m.terreno)))
      return orden((a, b) => cerca(a, b) || masMinis(a, b), encima.length > 0 ? encima : blancos)
    }
    case 4: {
      const debiles = blancos.filter(x => aMitadDeEfectivos(x, resolverUnidad(x)!))
      if (debiles.length > 0) return orden(cerca, debiles)
      if (blancos.some(x => !entera(x))) return orden((a, b) => heridas(a) - heridas(b), blancos.filter(x => !entera(x)))
      return orden((a, b) => masMinis(a, b) || cerca(a, b))
    }
    case 5:
      return orden((a, b) => cerca(b, a) || masMinis(a, b))
    default:
      return orden((a, b) => masMinis(a, b) || cerca(a, b))
  }
}

function disparar(u: UnidadEnMesa, blancos: UnidadEnMesa[], plan: PlanIA, m: Mesa): { accion: AccionIA; fuego?: string } {
  let fuego = plan.fuego
  let blanco = blancos.find(b => b.instanciaId === fuego)
  let porque = 'Fuego concentrado: todo el ejército apunta al mismo blanco.'
  if (!blanco) {
    let tirada = d6()
    if (tirada === 6) {
      // El blanco lo elige el MANDO más cercano, con su propio dado.
      const mando = masCercana(u, m.unidades.filter(x => x.bando === u.bando && enCampo(x) && rolDe(x) === 'mando'))
      const suya = 1 + Math.floor(Math.random() * 5)
      blanco = elegirBlanco(mando ?? u, blancos, mando ? suya : 2, m)
      fuego = blanco.instanciaId
      porque = `Sacó 6, Fuego concentrado: ${mando ? `${nombre(mando)} elige el blanco` : 'sin MANDO en mesa, va a la más numerosa'} y los demás lo copian si pueden.`
    } else {
      if (tirada > 5) tirada = 2
      blanco = elegirBlanco(u, blancos, tirada, m)
      const r = PRIORIDADES_BLANCO.find(x => x.roll === tirada)!
      porque = `Sacó ${tirada}, ${r.nombre}. ${r.descripcion}`
    }
  }
  return {
    fuego,
    accion: {
      id: u.instanciaId,
      tipo: 'atacar',
      modo: 'disparo',
      blancoId: blanco.instanciaId,
      texto: `Dispara a ${nombre(blanco)}`,
      porque,
      estado: { accion: 'disparo' },
      marca: 'ha_disparado',
    },
  }
}

// ─── Carga ───────────────────────────────────────────────────────────────────

/** Dónde termina una carga contra `e` moviendo hasta `alcance`, o null si no llega:
 *  a 1" si se puede, y si no a 2", sin trabarse con nadie más. */
function destinoCarga(u: UnidadEnMesa, e: UnidadEnMesa, alcance: Pulgadas, m: Mesa): Punto | null {
  const ruta = rutaDe(u, m, alcance)
  for (const sep of [0.9, 1.9]) {
    const r = u.radio + e.radio + sep
    const base = Math.atan2(u.pos.y - e.pos.y, u.pos.x - e.pos.x)
    const opciones = Array.from({ length: 48 }, (_, k) => base + (k * Math.PI) / 24)
      .map(a => ({ x: e.pos.x + Math.cos(a) * r, y: e.pos.y + Math.sin(a) * r }))
      .filter(pos => {
        if (!cabe(u, pos, m) || ruta(pos) > alcance) return false
        return trabadaCon({ ...u, pos }, m.unidades).every(x => x.instanciaId === e.instanciaId)
      })
      .sort((a, b) => ruta(a) - ruta(b))
    if (opciones.length > 0) return opciones[0]
  }
  return null
}

function cargar(u: UnidadEnMesa, m: Mesa): AccionIA | null {
  const cerca = m.unidades
    .filter(e => e.bando !== u.bando && enCampo(e) && distancia(u, e) <= 12)
    .sort((a, b) => distancia(u, a) - distancia(u, b))
  // Solo declara contra alguien a quien podría llegar con la mejor tirada.
  const e = cerca.find(x => destinoCarga(u, x, 12, m))
  if (!e) return null
  let total = d6() + d6()
  let hasta = destinoCarga(u, e, total, m)
  let porque = `Es una unidad de ASALTO y ${nombre(e)} está a ${coma(distancia(u, e))}". Tiró 2D6 y sacó ${total}.`
  // Repite si falló y con un 9 o menos llegaría.
  const estratagema = !hasta && destinoCarga(u, e, 9, m) ? puedeUsar(m.p, 'repeticion-mando', u) ?? undefined : undefined
  if (estratagema) {
    total = d6() + d6()
    hasta = destinoCarga(u, e, total, m)
    porque += ` Repitió la tirada con Repetición de mando y sacó ${total}.`
  }
  return hasta
    ? {
        id: u.instanciaId,
        tipo: 'cargar',
        texto: `Carga contra ${nombre(e)}: sacó ${total} y llega`,
        porque: porque + rodeo(u, hasta, m),
        hasta,
        alcance: total,
        blancoId: e.instanciaId,
        estado: { accion: 'cargo', d6: total, resumen: `Cargó (sacó ${total})` },
        marca: 'ha_cargado',
        estratagema,
      }
    : {
        id: u.instanciaId,
        tipo: 'cargar',
        texto: `Carga contra ${nombre(e)}: sacó ${total} y no llega`,
        porque: `${porque} No se mueve.`,
        blancoId: e.instanciaId,
        estado: { accion: 'paso', resumen: `Falló la carga (sacó ${total})` },
        estratagema,
      }
}

// ─── Agruparse y consolidar ──────────────────────────────────────────────────

/** El mejor lugar donde terminar, o null si moverse no le sirve de nada. */
function acomodar(u: UnidadEnMesa, m: Mesa): AccionIA | null {
  const { p } = m
  const { paso, combatieron } = pasoDe(p)
  const consolida = paso === 'consolidar'
  const modo = consolida ? modoConsolidar(p, u) : null
  const antes = trabadaCon(u, m.unidades)
  const alcance = alcanceDeCombate(p, u.instanciaId)
  const enemigos = m.unidades.filter(e => e.bando !== u.bando && enCampo(e) && distancia(u, e) <= alcance + 2)
  const enObj = (en: UnidadEnMesa) => Math.max(0, ...p.mesa.objetivos.map(o => parteEnObjetivo(en, o, m.terreno)))
  const separacion = (en: UnidadEnMesa) => Math.min(...enemigos.map(e => distancia(en, e)))

  // En rejilla alrededor, y pegada a cada enemigo cercano.
  const angulos = Array.from({ length: 24 }, (_, k) => (k * Math.PI) / 12)
  const candidatos = [
    ...angulos.flatMap(a =>
      Array.from({ length: alcance * 2 }, (_, k) => (k + 1) / 2).map(r => ({ x: u.pos.x + Math.cos(a) * r, y: u.pos.y + Math.sin(a) * r }))
    ),
    ...enemigos.flatMap(e => {
      const d = distanciaEntrePuntos(u.pos, e.pos)
      const avance = Math.min(alcance, distancia(u, e) - 0.05)
      return avance > 0 ? [{ x: u.pos.x + ((e.pos.x - u.pos.x) * avance) / d, y: u.pos.y + ((e.pos.y - u.pos.y) * avance) / d }] : []
    }),
  ]
  const ruta = rutaDe(u, m, alcance)
  const costo = (en: UnidadEnMesa) => (consolida ? -enObj(en) * 4 : 0) + (modo === 'objetivo' ? 0 : separacion(en))
  const mejor = candidatos
    .filter(pos => motivoNoMueve(p, u, pos) === null && cabe(u, pos, m) && ruta(pos) <= alcance + 0.01)
    .map(pos => ({ pos, en: { ...u, pos } }))
    .filter(({ en }) => {
      // No se mete con otros por gusto: solo la de asalto busca a quien no ha combatido.
      const nuevos = trabadaCon(en, m.unidades).filter(e => !antes.includes(e))
      if (antes.length > 0) return nuevos.length === 0
      return modo !== 'trabarse' || rolDe(u) === 'asalto' || nuevos.every(e => combatieron.includes(e.instanciaId))
    })
    .sort((a, b) => costo(a.en) - costo(b.en) || ruta(a.pos) - ruta(b.pos))[0]
  if (!mejor) return null

  const gana = enObj(mejor.en) - enObj(u)
  const cierra = antes.length > 0 && separacion(u) > 1 && separacion(mejor.en) <= separacion(u) - 0.5
  if (antes.length > 0 && !cierra && !(consolida && gana >= 0.15)) return null
  if (modo === 'objetivo' && gana <= 0) return null

  const cercano = enemigos.length > 0 ? nombre(enemigos.reduce((a, b) => (distancia(mejor.en, b) < distancia(mejor.en, a) ? b : a))) : ''
  const verbo = consolida ? 'Consolida' : 'Se agrupa'
  const d = coma(distanciaEntrePuntos(u.pos, mejor.pos))
  return {
    id: u.instanciaId,
    tipo: 'mover',
    texto: modo === 'objetivo' || (consolida && gana > 0) ? `${verbo} hacia el objetivo` : `${verbo} contra ${cercano}`,
    porque:
      (modo === 'objetivo'
        ? 'No tiene enemigos a 3" y hay un objetivo a su alcance: mete en él a todas las miniaturas que puede.'
        : consolida && gana > 0
          ? 'Sin soltar a quien la traba, mete más miniaturas en el objetivo.'
          : antes.length > 0
            ? 'Se acerca para que alcancen a pelear más miniaturas.'
            : paso === 'combatir'
              ? 'Combate a la carrera: ya no estaba trabada, así que primero se acerca y después ataca.'
              : 'Se acerca hasta quedar trabada.') + rodeo(u, mejor.pos, m),
    hasta: mejor.pos,
    alcance,
    estado: consolida ? { accion: 'consolido', resumen: `Consolidó ${d}"` } : { accion: 'agrupo', resumen: `Se agrupó ${d}"` },
  }
}

// ─── Decidir ─────────────────────────────────────────────────────────────────

/** Decide la siguiente acción de la IA en la fase actual. Tira los dados que hagan
 *  falta: llamar una vez por `claveIA`. */
export function decidirIA(p: Partida, previo: PlanIA | null, descartar?: string): PlanIA {
  const { fase, estadoFase, turnoDe } = p.juego
  const { unidades } = p.mesa
  const terreno = terrenoDePiezas(p.mesa.piezas)
  const ctx = { unidades, terreno, unicas: p.juego.unicas ?? [], permisos: permisosDe(p), reveladas: reveladasEn(p) }
  const m: Mesa = { p, unidades, terreno, ctx }

  const plan: PlanIA = {
    ...previo,
    clave: claveIA(p),
    descartados: descartar ? [...(previo?.descartados ?? []), descartar] : previo?.descartados,
    accion: null,
  }
  if (turnoDe === 'oponente' && !plan.directiva) {
    plan.directiva = d6()
    if (plan.directiva === 6) plan.grupos = { asalto: d6(), resto: d6() }
  }

  const visto = (u: UnidadEnMesa) => (b: UnidadEnMesa) => !plan.descartados?.includes(`${u.instanciaId}:${b.instanciaId}`)
  const pendientes = unidades
    .filter(u => u.bando === 'oponente' && enCampo(u) && !estaHecha(estadoFase[u.instanciaId]))
    .sort((a, b) => ORDEN.indexOf(rolDe(a)) - ORDEN.indexOf(rolDe(b)))
  const aptas = pendientes.filter(u => aptitud(u, fase as Fase, ctx).apta)
  // Aparte: responder a una consolidación también le toca a una que ya actuó.
  const pendientesDeCombate = fase === 'combate' ? unidades.filter(u => u.bando === 'oponente' && puedeCombatir(u, p)) : []

  // En tu turno solo reacciona, salvo en combate, donde además se alternan.
  if (turnoDe === 'propio' && fase !== 'combate') {
    const r = reaccionDeDisparo(p)
    const d = drenaje(p)
    if (r && visto(r.u)(r.blanco)) plan.accion = accionRepentina(r)
    else if (d) plan.accion = accionReanimar(p, d.u, d.estratagema)
    return plan
  }

  switch (fase) {
    case 'mando': {
      const u = aptas[0]
      if (!u) {
        // Al final de su fase de mando.
        const r = masDanada(p)[0]
        if (r) plan.accion = accionReanimar(p, r)
        break
      }
      // Acobardada no controlaría el objetivo donde está: ahí no se arriesga.
      const valor = objetivosAlAlcance(p, u).length > 0 ? puedeUsar(p, 'valor-insensato', u) : null
      if (valor) {
        plan.accion = {
          id: u.instanciaId,
          tipo: 'liderazgo',
          texto: 'Supera el acobardamiento sin tirar',
          porque: `Está en un objetivo y acobardada no lo controlaría. ${valor.nombre}: ${valor.efecto} Solo una vez por batalla.`,
          estado: { accion: 'paso', resumen: 'Superó el acobardamiento' },
          estratagema: valor,
        }
        break
      }
      const lid = parseInt(resolverUnidad(u)!.stats.LID, 10)
      const total = d6() + d6()
      const pasa = total >= lid
      plan.accion = {
        id: u.instanciaId,
        tipo: 'liderazgo',
        texto: `Acobardamiento: sacó ${total} y ${pasa ? 'lo supera' : 'queda acobardada'}`,
        porque: `Está acobardada o a mitad de efectivos: tira 2D6 y necesita ${lid} o más.${pasa ? '' : ' Acobardada, no controla objetivos.'}`,
        estado: { accion: 'paso', resumen: pasa ? 'Superó el acobardamiento' : 'Quedó acobardada' },
        marca: pasa ? undefined : 'acobardada',
        quitar: pasa ? 'acobardada' : undefined,
      }
      break
    }
    case 'movimiento':
      if (aptas[0]) plan.accion = mover(aptas[0], plan, m)
      else {
        for (const u of reservasDe(p, 'oponente').filter(x => puedeLlegar(p, x) && !estaHecha(estadoFase[x.instanciaId]))) {
          plan.accion = llegar(u, m)
          if (plan.accion) break
        }
      }
      break
    case 'disparo':
      for (const u of aptas) {
        const blancos = blancosDe(u, { ...ctx, modo: 'disparo' }).filter(visto(u))
        if (blancos.length === 0) continue
        const r = disparar(u, blancos, plan, m)
        plan.fuego = r.fuego
        plan.accion = r.accion
        break
      }
      break
    case 'carga':
      for (const u of aptas.filter(x => rolDe(x) === 'asalto')) {
        plan.accion = cargar(u, m)
        if (plan.accion) break
      }
      break
    case 'combate': {
      const { paso } = pasoDe(p)
      const responde = pendientesDeCombate.length > 0
      if (paso === 'agruparse' || (paso === 'consolidar' && !responde)) {
        if (quienActua(p) !== 'oponente') break
        for (const u of pendientes.filter(x => puedeMoverEnCombate(p, x))) {
          plan.accion = acomodar(u, m)
          if (plan.accion) break
        }
        break
      }
      // Primero las que cargaron este turno; después, la que más aguanta.
      const cargo = (u: UnidadEnMesa) => (turnoDe === 'oponente' && u.marcas.includes('ha_cargado') ? 0 : 1)
      const contra = contraofensiva(p)
      const u = contra?.u ?? pendientesDeCombate.sort((a, b) => cargo(a) - cargo(b))[0]
      if (!u) {
        const s = servidumbre(p)
        const o = orbe(p)
        if (s) plan.accion = accionReanimar(p, s.u, s.estratagema)
        else if (o) plan.accion = accionReanimar(p, o, undefined, true)
        break
      }
      const trabas = trabadaCon(u, unidades)
      if (trabas.length === 0) {
        plan.accion = acomodar(u, m) ?? {
          id: u.instanciaId,
          tipo: 'quieta',
          texto: 'No alcanza a combatir',
          porque: 'Ya no está trabada y no tiene cómo llegar a otro enemigo.',
          estado: { accion: 'paso', resumen: 'No alcanzó a combatir' },
        }
        break
      }
      const blanco = elegirBlanco(u, trabas, 4, m)
      plan.accion = {
        id: u.instanciaId,
        tipo: 'atacar',
        modo: 'combate',
        blancoId: blanco.instanciaId,
        texto: `Combate contra ${nombre(blanco)}`,
        estratagema: contra?.estratagema,
        porque: contra
          ? 'Te queda otra unidad que cargó, así que se adelanta con Contraofensiva antes de recibir más golpes.'
          : responde && paso === 'consolidar'
            ? 'La trabaste al consolidar y no había combatido: responde ahora.'
            : `Está trabada${cargo(u) === 0 ? ' y cargó, así que combate primero' : ''}. Entre quienes la traban, ataca a la más debilitada.`,
        estado: { accion: 'combatio' },
      }
      break
    }
    case 'final':
      break
  }
  return plan
}

export function planDe(p: Partida): PlanIA | null {
  return (p.oponente.plan as PlanIA | null) ?? null
}

export function nombreDirectiva(plan: PlanIA | null): string | null {
  return DIRECTIVAS_MOVIMIENTO.find(d => d.roll === plan?.directiva)?.nombre ?? null
}
