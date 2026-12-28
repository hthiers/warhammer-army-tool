import type { Estratagema } from '../types'
import type { ObjetivoMesa, UnidadEnMesa } from '../types/tablero'
import { ESTRATAGEMAS_UNIVERSALES } from '../data/estratagemasUniversales'
import { ESTRATAGEMAS } from '../data/necrones/estratagemas'
import { enCampo } from '../engine/ataque'
import { terrenoDePiezas } from '../data/tablero/footprints'
import { controlObjetivo, distancia, enObjetivo } from '../engine/geometria'
import { heridasMaximas, heridasTotales } from '../engine/heridas'
import { ocDe } from '../engine/adjuntas'
import { resolverUnidad } from '../engine/informe'
import type { EstratagemaUsada, Partida } from './tipos'

// ─── Estratagemas y reanimación de la IA ─────────────────────────────────────
//
// Solo las estratagemas que la app sabe resolver entera. Límites de 15.01: cada una una
// vez por fase, y una por unidad en la fase. Una acobardada no puede recibirlas (01.07).

export type IdEstratagemaIA =
  | 'repeticion-mando'
  | 'valor-insensato'
  | 'disparos-preventivos'
  | 'contraofensiva'
  | 'nanosaturacion'
  | 'protocolosEvasivos'
  | 'servidumbreEterna'
  | 'drenajePotencialidades'

/** La estratagema si el ejército de la IA la tiene: básica, o de un destacamento suyo. */
function disponible(p: Partida, id: IdEstratagemaIA): Estratagema | undefined {
  const propias = (p.preparacion.enemigo?.destacamentos ?? []).flatMap(d => ESTRATAGEMAS[d] ?? [])
  return [...ESTRATAGEMAS_UNIVERSALES, ...propias].find(e => e.id === id)
}

export const momento = (p: Partida) => `${p.juego.ronda}-${p.juego.turnoDe}-${p.juego.fase}`

/** El uso ya listo para gastar, o null si no puede usarla sobre esa unidad ahora. */
export function puedeUsar(p: Partida, id: IdEstratagemaIA, u: UnidadEnMesa): EstratagemaUsada | null {
  const e = disponible(p, id)
  if (!e || p.juego.pm.oponente < e.pm || u.marcas.includes('acobardada')) return null
  const usadas = (p.juego.estratagemas ?? []).filter(x => x.lado !== 'propio')
  const ahora = usadas.filter(x => x.momento === momento(p))
  if (ahora.some(x => x.id === id || x.unidadId === u.instanciaId)) return null
  if (id === 'valor-insensato' && usadas.some(x => x.id === id)) return null
  return { id, nombre: e.nombre, pm: e.pm, efecto: e.efecto, unidadId: u.instanciaId, momento: momento(p) }
}

/** ¿Está en vigor esta fase sobre la unidad? */
export function enVigor(p: Partida, id: IdEstratagemaIA, unidadId: string): boolean {
  return (p.juego.estratagemas ?? []).some(x => x.id === id && x.unidadId === unidadId && x.momento === momento(p))
}

const turno = (p: Partida) => `${p.juego.ronda}-${p.juego.turnoDe}`

/** La unidad puede activar su Orbe: una vez por batalla, y solo una unidad por turno. */
export function tieneOrbe(p: Partida, u: UnidadEnMesa): boolean {
  if (p.mesa.unidades.some(x => x.adjuntos?.some(a => a.orbe === turno(p)))) return false
  return u.adjuntos?.some(a => a.orbe === '' && a.miniaturas > 0) ?? false
}

export function gastarOrbe(p: Partida, u: UnidadEnMesa): UnidadEnMesa {
  return { ...u, adjuntos: u.adjuntos?.map(a => (a.orbe === '' && a.miniaturas > 0 ? { ...a, orbe: turno(p) } : a)) }
}

export const tieneClave = (u: UnidadEnMesa, clave: string) => resolverUnidad(u)?.palabrasClave.includes(clave) ?? false

// ─── Objetivos ───────────────────────────────────────────────────────────────


export function objetivosAlAlcance(p: Partida, u: UnidadEnMesa): ObjetivoMesa[] {
  const terreno = terrenoDePiezas(p.mesa.piezas)
  return p.mesa.objetivos.filter(o => enObjetivo(u, o, terreno))
}

export function enObjetivoSuyo(p: Partida, u: UnidadEnMesa): boolean {
  return objetivosAlAlcance(p, u).some(
    o => controlObjetivo(o, p.mesa.unidades.filter(enCampo), ocDe, terrenoDePiezas(p.mesa.piezas)).controlaA === u.bando
  )
}

// ─── Protocolos de reanimación ───────────────────────────────────────────────

const dado = (caras: number) => 1 + Math.floor(Math.random() * caras)

export function puedeReanimar(u: UnidadEnMesa): boolean {
  if (u.bando !== 'oponente' || !enCampo(u) || !tieneClave(u, 'Necrones')) return false
  const her = resolverUnidad(u)!.stats.HER
  return heridasTotales(u, her) < heridasMaximas(u, her)
}

/** Heridas que reanima: 1D3 (1D6 con el Orbe), con lo que agregan los Guerreros y el Reanimador. */
export function tirarReanimacion(p: Partida, u: UnidadEnMesa, extra = 0, caras = 3): { total: number; detalle: string } {
  const partes: string[] = []
  let total = 0
  const sumar = (n: number, de: string) => {
    total += n
    partes.push(`${n} (${de})`)
  }
  const reanimador = p.mesa.unidades.some(
    x => x.bando === u.bando && enCampo(x) && x.unidadId === 'reanimadorCanoptico' && distancia(x, u) <= 3
  )
  const tirarDados = () => [dado(caras), reanimador ? dado(3) : 0]
  let dados = tirarDados()
  // Su número es legión: repite todos los dados si salieron bajo el promedio.
  const repite = tieneClave(u, 'Guerreros Necrones') && dados[0] + dados[1] < (caras + 1) / 2 + (reanimador ? 2 : 0)
  if (repite) dados = tirarDados()
  sumar(dados[0], `1D${caras}${repite ? ', repetido por los Guerreros' : ''}`)
  if (reanimador) sumar(dados[1], '1D3 del Reanimador a 3" o menos')
  if (extra) sumar(extra, 'por la estratagema')
  return { total, detalle: partes.join(' + ') }
}
