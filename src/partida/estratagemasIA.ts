import type { Estratagema } from '../types'
import type { ObjetivoMesa, UnidadEnMesa } from '../types/tablero'
import { ESTRATAGEMAS_UNIVERSALES } from '../data/estratagemasUniversales'
import { ESTRATAGEMAS } from '../data/necrones/estratagemas'
import { enCampo } from '../engine/ataque'
import { RANGO_OBJETIVO, controlObjetivo, distancia, distanciaAPunto } from '../engine/geometria'
import { heridasMaximas, heridasTotales } from '../engine/heridas'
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

export const tieneClave = (u: UnidadEnMesa, clave: string) => resolverUnidad(u)?.palabrasClave.includes(clave) ?? false

// ─── Objetivos ───────────────────────────────────────────────────────────────

const ocDe = (u: UnidadEnMesa) => (resolverUnidad(u)?.stats.OC ?? 0) * u.miniaturas

export function objetivosAlAlcance(p: Partida, u: UnidadEnMesa): ObjetivoMesa[] {
  return p.mesa.objetivos.filter(o => distanciaAPunto(u, o.pos) <= RANGO_OBJETIVO)
}

export function enObjetivoSuyo(p: Partida, u: UnidadEnMesa): boolean {
  return objetivosAlAlcance(p, u).some(
    o => controlObjetivo(o, p.mesa.unidades.filter(enCampo), ocDe).controlaA === u.bando
  )
}

// ─── Protocolos de reanimación ───────────────────────────────────────────────

const dado = (caras: number) => 1 + Math.floor(Math.random() * caras)

export function puedeReanimar(u: UnidadEnMesa): boolean {
  if (u.bando !== 'oponente' || !enCampo(u) || !tieneClave(u, 'Necrones')) return false
  const her = resolverUnidad(u)!.stats.HER
  return heridasTotales(u, her) < heridasMaximas(u, her)
}

/** Heridas que reanima: 1D3, con lo que cambian los Guerreros y el Reanimador. */
export function tirarReanimacion(p: Partida, u: UnidadEnMesa, extra = 0): { total: number; detalle: string } {
  const partes: string[] = []
  let total = 0
  const sumar = (n: number, de: string) => {
    total += n
    partes.push(`${n} (${de})`)
  }
  if (!tieneClave(u, 'Guerreros Necrones')) sumar(dado(3), '1D3')
  else if (enObjetivoSuyo(p, u)) sumar(dado(3) + 3, '1D3+3, Guerreros en un objetivo que controlan')
  else sumar(dado(6), '1D6 de los Guerreros')
  const reanimador = p.mesa.unidades.some(
    x => x.bando === u.bando && enCampo(x) && x.unidadId === 'reanimadorCanoptico' && distancia(x, u) <= 12
  )
  if (reanimador) sumar(dado(3), '1D3 del Reanimador a 12" o menos')
  if (extra) sumar(extra, 'por la estratagema')
  return { total, detalle: partes.join(' + ') }
}
