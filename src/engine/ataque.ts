import type { Bono, ArmaCombate, ArmaDistancia, Unidad } from '../types'
import type { Terreno, UnidadEnMesa } from '../types/tablero'
import { ZONA_AMENAZA, alcanceArma, distancia, enCobertura, lineaDeVision } from './geometria'
import { aplicarDano, heridasTotales } from './heridas'
import { resolverUnidad } from './informe'

// ─── Secuencia de ataque ─────────────────────────────────────────────────────
//
// rules/02-atacar-y-secuencia.md y rules/05-habilidades.md. Calcula cuántos dados se
// tiran y qué resultado hace falta, y resuelve salvaciones y daño. No sabe quién tira:
// cada paso acepta el resultado de unos dados físicos o de `tirar*`.
//
// No aplica las habilidades de cada unidad (repeticiones, bonos), solo las del arma.
// Ninguna ficha tiene hoy armas [INDIRECTA]: todo disparo exige ver al blanco.

export type ModoAtaque = 'disparo' | 'combate'
export type Arma = ArmaDistancia | ArmaCombate

export const estaViva = (u: UnidadEnMesa) => !u.marcas.includes('destruida')
export const enCampo = (u: UnidadEnMesa) => estaViva(u) && !u.marcas.includes('en_reserva')

export function trabadaCon(u: UnidadEnMesa, unidades: UnidadEnMesa[]): UnidadEnMesa[] {
  return unidades.filter(e => e.bando !== u.bando && enCampo(e) && distancia(u, e) <= ZONA_AMENAZA)
}

const tiene = (a: Arma, regla: RegExp) => regla.test(a.especial ?? '')
const valorDe = (a: Arma, regla: RegExp) => Number((a.especial ?? '').match(regla)?.[1] ?? 0)
const ASALTO = /\basalto\b/i
/** [PISTOLA] y [A QUEMARROPA] son lo mismo (24.27); las fichas usan «Pistola». */
const PISTOLA = /pistola|a quemarropa/i
const ADICIONAL = /ataques adicionales/i
const AREA = /(^|,\s*)área/i
const UNICO = /disparo único/i

export const esGrande = (p: Unidad) => p.palabrasClave.some(k => k === 'Monstruo' || k === 'Vehículo')
export const esUnica = (a: Arma) => tiene(a, UNICO)
export const armasDe = (p: Unidad, modo: ModoAtaque): Arma[] => (modo === 'disparo' ? p.distancia : p.combate)

/** Lo que las reglas del ejército le permiten a una unidad pese a haber avanzado o
 *  retrocedido. */
export interface Permisos {
  dispararTrasAvanzar: boolean
  dispararTrasRetroceder: boolean
  cargarTrasAvanzar: boolean
  cargarTrasRetroceder: boolean
}

export interface Contexto {
  modo: ModoAtaque
  unidades: UnidadEnMesa[]
  terreno: Terreno[]
  /** Armas [DISPARO ÚNICO] ya gastadas, como `instanciaId:índice`. */
  unicas: string[]
  permisos?: (u: UnidadEnMesa) => Permisos
}

// ── Qué se puede elegir ──────────────────────────────────────────────────────

/** Por qué no se puede atacar a ese blanco, o null si se puede. */
export function motivoNoBlanco(u: UnidadEnMesa, blanco: UnidadEnMesa, ctx: Contexto): string | null {
  const perfil = resolverUnidad(u)
  const perfilBlanco = resolverUnidad(blanco)
  if (!perfil || !perfilBlanco || !enCampo(blanco)) return 'No está en el campo de batalla.'
  if (blanco.bando === u.bando) return 'Es de su mismo ejército.'
  const juntas = distancia(u, blanco) <= ZONA_AMENAZA
  if (ctx.modo === 'combate') return juntas ? null : 'No está trabada con ella: tiene que estar a 2" o menos.'

  if (!juntas) {
    if (!esGrande(perfil) && trabadaCon(u, ctx.unidades).length > 0) return 'Está trabada: solo puede disparar a quien la traba.'
    if (!esGrande(perfilBlanco) && trabadaCon(blanco, ctx.unidades).length > 0) return 'Ese blanco está trabado con otra unidad tuya.'
  }
  if (!lineaDeVision(u, blanco, ctx.terreno)) return 'No la ve: el terreno tapa la vista.'
  const motivos = perfil.distancia.map((_, i) => motivoNoArma(u, blanco, i, ctx))
  return motivos.includes(null) ? null : motivos[0] ?? 'No tiene armas a distancia.'
}

/** Perfiles «cazador»: solo contra Monstruo o Vehículo. */
const CAZADOR = /cazador/i

/** Por qué esa arma no puede atacar a ese blanco, o null si puede. */
export function motivoNoArma(u: UnidadEnMesa, blanco: UnidadEnMesa, i: number, ctx: Contexto): string | null {
  const perfil = resolverUnidad(u)
  const arma = perfil && armasDe(perfil, ctx.modo)[i]
  if (!perfil || !arma) return 'No existe.'
  const perfilBlanco = resolverUnidad(blanco)
  if (tiene(arma, CAZADOR) && perfilBlanco && !esGrande(perfilBlanco)) return 'Solo contra Monstruo o Vehículo.'
  if (!('rango' in arma)) return null
  const d = distancia(u, blanco)
  const alcance = alcanceArma(arma.rango)
  if (typeof alcance !== 'number' || d > alcance) return `Fuera de alcance: está a ${d}" y llega a ${arma.rango}.`
  if (u.marcas.includes('avanzada') && !tiene(arma, ASALTO) && !ctx.permisos?.(u).dispararTrasAvanzar) return 'Avanzó y no es de Asalto.'
  if (trabadaCon(u, ctx.unidades).length > 0) {
    if (!esGrande(perfil) && !tiene(arma, PISTOLA)) return 'Está trabada y no es Pistola.'
    if (tiene(arma, AREA) && d <= ZONA_AMENAZA) return 'Un arma de Área no puede atacar a quien la traba.'
  }
  if (esUnica(arma) && ctx.unicas.includes(`${u.instanciaId}:${i}`)) return 'Ya la usó en esta batalla.'
  return null
}

export function blancosDe(u: UnidadEnMesa, ctx: Contexto): UnidadEnMesa[] {
  return ctx.unidades.filter(e => motivoNoBlanco(u, e, ctx) === null)
}

/** Dos perfiles de una misma arma («Lanzamisiles – frag» y «– perforante»): cada
 *  miniatura dispara con uno. */
function mismaArma(a: Arma, b: Arma): boolean {
  const raiz = (x: Arma) => x.nombre.split(/\s[–—]\s/)[0]
  return raiz(a) === raiz(b)
}

/** Cuántas miniaturas pueden usar el arma `i`, dadas las que ya usan las demás. Al
 *  combatir, cada una usa un arma (más las adicionales); al disparar, sus pistolas o
 *  sus otras armas (24.07), salvo monstruos y vehículos. */
export function topeDeArma(perfil: Unidad, modo: ModoAtaque, i: number, usos: number[], miniaturas: number): number {
  const armas = armasDe(perfil, modo)
  if (modo === 'combate') {
    if (tiene(armas[i], ADICIONAL)) return miniaturas
    const otras = usos.reduce((s, n, j) => (j === i || tiene(armas[j], ADICIONAL) ? s : s + n), 0)
    return Math.max(0, miniaturas - otras)
  }
  const perfiles = usos.reduce((s, n, j) => (j !== i && mismaArma(armas[i], armas[j]) ? s + n : s), 0)
  if (esGrande(perfil)) return Math.max(0, miniaturas - perfiles)
  const pistola = tiene(armas[i], PISTOLA)
  const otras = Math.max(0, ...usos.filter((_, j) => tiene(armas[j], PISTOLA) !== pistola))
  return Math.max(0, miniaturas - Math.max(otras, perfiles))
}

/** Equipo supuesto: las armas que no son opcionales. Las fichas no dicen qué lleva cada
 *  miniatura, así que el jugador lo ajusta la primera vez. */
export function usosPorDefecto(perfil: Unidad, modo: ModoAtaque, disponibles: boolean[], miniaturas: number): number[] {
  const armas = armasDe(perfil, modo)
  const usos = armas.map(() => 0)
  const poner = (i: number) => (usos[i] = topeDeArma(perfil, modo, i, usos, miniaturas))
  const orden = armas.map((_, i) => i).filter(i => disponibles[i])
  const deSerie = orden.filter(i => !armas[i].opcional && !armas[i].esAlternativa)
  // Las que no son pistola primero: se llevan a las miniaturas.
  deSerie.sort((a, b) => Number(tiene(armas[a], PISTOLA)) - Number(tiene(armas[b], PISTOLA)))
  deSerie.forEach(poner)
  if (usos.every(n => n === 0) && orden.length > 0) poner(orden[0])
  return usos
}

/** Si el blanco tiene cobertura (13.08), hasta donde se puede saber con una ficha por
 *  unidad: infantería en terreno, o Sigilo. Lo de «no completamente visible» lo ve el
 *  jugador en la mesa y lo corrige. */
export function coberturaProbable(blanco: UnidadEnMesa, terreno: Terreno[]): boolean {
  const p = resolverUnidad(blanco)
  if (!p) return false
  if (p.habilidades.some(h => /^sigilo/i.test(h.nombre))) return true
  return p.palabrasClave.some(k => /^(infantería|bestias?|enjambres?)$/i.test(k)) && enCobertura(blanco, terreno)
}

// ── Cálculo ──────────────────────────────────────────────────────────────────

interface Dados {
  n: number
  caras: number
  mas: number
}

function leerDados(v: number | string): Dados {
  if (typeof v === 'number') return { n: 0, caras: 0, mas: v }
  const m = v.match(/^(\d*)D(\d+)(?:\+(\d+))?$/i)
  return m ? { n: Number(m[1] || 1), caras: Number(m[2]), mas: Number(m[3] ?? 0) } : { n: 0, caras: 0, mas: Number(v) || 0 }
}

export interface PerfilAtaque {
  indice: number
  nombre: string
  usos: number
  /** Dados de ataque fijos, más `azar` si la cantidad se tira. */
  fijos: number
  azar: { n: number; caras: number } | null
  /** Mínimo para impactar; null si impacta automáticamente. */
  impacta: number | null
  hiere: number
  /** Desde cuánto es herida crítica (sin modificar). */
  critica: number
  /** Mínimo de la salvación del blanco; null si no puede salvar. */
  salva: number | null
  dano: Dados
  letales: boolean
  sostenidos: number
  devastadoras: boolean
  repiteImpactar: 'unos' | 'todo' | null
  repiteHerir: 'unos' | 'todo' | null
  repiteDano: boolean
  /** Habilidades de la unidad ya sumadas. */
  notas: string[]
  riesgo: boolean
}

const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const simple = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function minimoParaHerir(f: number, r: number): number {
  if (f >= r * 2) return 2
  if (f > r) return 3
  if (f === r) return 4
  return f * 2 <= r ? 6 : 5
}

export interface Condiciones {
  cobertura: boolean
  /** Pulgadas que movió este turno: [PESADA] pide 3" o menos. */
  recorrido: number
  /** Disparos repentinos (15.09): solo impacta con 6 sin modificar. */
  repentino?: boolean
  /** -1 a herir si la Fuerza supera la Resistencia (Protocolos Evasivos). */
  evasiva?: boolean
  /** Penalizaciones de 1 que declara quien defiende, por sus estratagemas. */
  penaliza?: { impactar?: boolean; herir?: boolean; fp?: boolean }
}

/** Habilidades de la unidad que cambian este ataque. */
function bonosDe(u: UnidadEnMesa, blanco: UnidadEnMesa, perfil: Unidad, pb: Unidad, arma: Arma, ctx: Contexto): Bono[] {
  return (perfil.bonos ?? []).filter(({ modo, arma: cual, si = {} }) => {
    if (modo && modo !== ctx.modo) return false
    if (cual && !cual.test(arma.nombre)) return false
    if (si.cargo && !u.marcas.includes('ha_cargado')) return false
    if (si.hasta && distancia(u, blanco) > si.hasta) return false
    if (si.blanco && (si.blanco === 'grande') !== esGrande(pb)) return false
    if (si.heridas && (u.heridasRestantes ?? perfil.stats.HER) > si.heridas) return false
    const cerca = si.aislado
    return !cerca || !ctx.unidades.some(
      x => x.instanciaId !== blanco.instanciaId && x.bando === blanco.bando && enCampo(x) && distancia(x, blanco) <= cerca
    )
  })
}

export function calcular(
  u: UnidadEnMesa,
  blanco: UnidadEnMesa,
  indice: number,
  usos: number,
  ctx: Contexto,
  cond: Condiciones
): PerfilAtaque {
  const perfil = resolverUnidad(u)!
  const pb = resolverUnidad(blanco)!
  const arma = armasDe(perfil, ctx.modo)[indice]
  const aDistancia = 'rango' in arma
  const juntas = distancia(u, blanco) <= ZONA_AMENAZA
  const alcance = aDistancia ? alcanceArma(arma.rango) : null
  const bonos = bonosDe(u, blanco, perfil, pb, arma, ctx)
  const suma = (k: 'A' | 'F' | 'FP' | 'D' | 'impactar' | 'herir') => bonos.reduce((s, b) => s + (b[k] ?? 0), 0)
  const repite = (k: 'impactar' | 'herir') =>
    bonos.some(b => b.repite?.[k] === 'todo') ? 'todo' : bonos.some(b => b.repite?.[k] === 'unos') ? 'unos' : null
  const fuerza = arma.F + suma('F')
  /** «Heridas Devastadoras (no Monstruo/Vehículo)» y parecidas. */
  const vale = (regla: string) =>
    tiene(arma, new RegExp(regla, 'i')) && !(esGrande(pb) && tiene(arma, new RegExp(`${regla} \\(no`, 'i')))
  const mitad = typeof alcance === 'number' && distancia(u, blanco) * 2 <= alcance

  // Dados de ataque.
  const a = leerDados(arma.A)
  const cincos = Math.floor(blanco.miniaturas / 5)
  let extra = suma('A')
  if (tiene(arma, AREA)) extra += (valorDe(arma, /área (\d+)/i) || 1) * cincos
  if (tiene(arma, /tajar/i)) extra += (valorDe(arma, /tajar (\d+)/i) || 1) * cincos
  if (mitad) extra += valorDe(arma, /fuego rápido (\d+)/i)

  // Impactar. La cobertura empeora el atributo; lo demás modifica la tirada.
  const base = parseInt(aDistancia ? arma.HP : arma.HA, 10)
  let impacta: number | null = null
  if (!tiene(arma, /ráfaga|torrente/i) && !Number.isNaN(base)) {
    let m = base
    if (aDistancia) {
      if (cond.cobertura && !tiene(arma, /ignora cobertura/i)) m += 1
      const trabada = trabadaCon(u, ctx.unidades).length > 0
      if (tiene(arma, /pesada/i) && !trabada && cond.recorrido <= 3) m -= 1
      const aQuemarropa = tiene(arma, PISTOLA) && juntas
      const blancoTrabado = esGrande(pb) && trabadaCon(blanco, ctx.unidades).length > 0
      if (!aQuemarropa && ((esGrande(perfil) && trabada) || blancoTrabado)) m += 1
    }
    impacta = entre(m - suma('impactar'), 2, 6)
  }
  if (impacta !== null && cond.penaliza?.impactar) impacta = entre(impacta + 1, 2, 6)
  if (cond.repentino) impacta = 6

  // Herir.
  let critica = 6
  for (const [, clave, n] of (arma.especial ?? '').matchAll(/anti-?\s?([^\s,]+) (\d)\+/gi)) {
    if (pb.palabrasClave.some(k => simple(k) === simple(clave))) critica = Math.min(critica, Number(n))
  }
  const lanza = tiene(arma, /\blanza\b/i) && u.marcas.includes('ha_cargado') ? 1 : 0
  const evasiva = cond.evasiva && aDistancia && fuerza > pb.stats.RES ? 1 : 0
  const hiere = Math.min(critica, entre(minimoParaHerir(fuerza, pb.stats.RES) - lanza - suma('herir') + evasiva + (cond.penaliza?.herir ? 1 : 0), 2, 6))

  // Salvar: la mejor entre armadura (con FP) e invulnerable.
  const fpArma = arma.FP - suma('FP')
  const fp = cond.penaliza?.fp ? Math.min(0, fpArma + 1) : fpArma
  const salva = Math.max(2, Math.min((parseInt(pb.stats.SALV, 10) || 7) - fp, parseInt(pb.stats.INV, 10) || 7))

  const dano = leerDados(arma.D)
  dano.mas += suma('D')
  if (mitad) dano.mas += valorDe(arma, /(?:fusión|melta) (\d+)/i)

  return {
    indice,
    nombre: arma.nombre,
    usos,
    fijos: (a.mas + extra) * usos,
    azar: a.n > 0 ? { n: a.n * usos, caras: a.caras } : null,
    impacta,
    hiere,
    critica,
    salva: salva > 6 ? null : salva,
    dano,
    letales: vale('impactos letales'),
    sostenidos: Math.max(valorDe(arma, /golpes sostenidos (\d+)/i), ...bonos.map(b => b.sostenidos ?? 0)),
    devastadoras: vale('heridas devastadoras'),
    repiteImpactar: repite('impactar'),
    repiteHerir: tiene(arma, /acoplada/i) ? 'todo' : repite('herir'),
    repiteDano: bonos.some(b => b.repite?.dano),
    notas: [...new Set(bonos.map(b => b.nombre))],
    riesgo: tiene(arma, /de riesgo/i),
  }
}

export const textoDados = (p: PerfilAtaque) =>
  p.azar ? `${p.azar.n}D${p.azar.caras}${p.fijos ? `+${p.fijos}` : ''}` : String(p.fijos)

export const textoDano = ({ dano: d }: PerfilAtaque) =>
  d.n > 0 ? `${d.n}D${d.caras}${d.mas ? `+${d.mas}` : ''}` : String(d.mas)

// ── Tiradas ──────────────────────────────────────────────────────────────────

const dado = (caras = 6) => 1 + Math.floor(Math.random() * caras)
const tirar = (n: number, caras = 6) => Array.from({ length: n }, () => dado(caras))

const repetir = (d: number, minimo: number, cuales: 'unos' | 'todo' | null) =>
  (cuales === 'todo' && d < minimo) || (cuales === 'unos' && d === 1) ? dado() : d

/** `criticos` va incluido en `exitos`. */
export interface Tirada {
  exitos: number
  criticos: number
}

export const tirarCantidad = (p: PerfilAtaque) =>
  p.fijos + (p.azar ? tirar(p.azar.n, p.azar.caras).reduce((a, b) => a + b, 0) : 0)

export function tirarImpactar(n: number, p: PerfilAtaque): Tirada {
  const r = tirar(n).map(d => repetir(d, p.impacta ?? 1, p.repiteImpactar))
  return { exitos: r.filter(d => d >= (p.impacta ?? 1)).length, criticos: r.filter(d => d === 6).length }
}

export function tirarHerir(n: number, p: PerfilAtaque): Tirada {
  const r = tirar(n).map(d => repetir(d, p.hiere, p.repiteHerir))
  return { exitos: r.filter(d => d >= p.hiere).length, criticos: r.filter(d => d >= p.critica).length }
}

/** Tiradas de riesgo falladas (06.03): con 1-2. */
export const tirarRiesgo = (n: number) => tirar(n).filter(d => d <= 2).length

const sumaDano = (p: PerfilAtaque) => tirar(p.dano.n, p.dano.caras).reduce((a, b) => a + b, 0)

/** Heridas que pierde la unidad por esa cantidad de ataques sin salvar. Cada ataque daña
 *  a una sola miniatura: lo que sobra se pierde. Vale también para las mortales de
 *  [HERIDAS DEVASTADORAS], que van al final y tienen el mismo límite (24.10). */
export function danar(blanco: UnidadEnMesa, previas: number, ataques: number, p: PerfilAtaque): number {
  const perfil = resolverUnidad(blanco)!
  const her = perfil.stats.HER
  const nhd = Number(perfil.habilidades.map(h => h.nombre.match(/no hay dolor (\d)\+/i)?.[1]).find(Boolean) ?? 7)
  let perdidas = 0
  for (let k = 0; k < ataques; k++) {
    const u = conPerdidas(blanco, her, previas + perdidas)
    if (u.miniaturas === 0) break
    let azar = sumaDano(p)
    // Repite si sacó menos que el promedio.
    if (p.repiteDano && azar < (p.dano.n * (p.dano.caras + 1)) / 2) azar = sumaDano(p)
    const d = p.dano.mas + azar
    const evita = nhd <= 6 ? tirar(d).filter(x => x >= nhd).length : 0
    perdidas += Math.min(d - evita, u.heridasRestantes ?? her)
  }
  return perdidas
}

export interface Dano {
  /** Dados de salvación, de menor a mayor. */
  salvaciones: number[]
  salvadas: number
  /** Heridas que pierde la unidad de verdad, sin contar el daño sobrante. */
  perdidas: number
}

/** Salvaciones y daño (05.03 y 05.04) sobre una unidad que ya perdió `previas` heridas
 *  en este ataque. Las tira quien defiende. */
export function resolverDano(blanco: UnidadEnMesa, previas: number, heridas: number, devastadoras: number, p: PerfilAtaque): Dano {
  const salvaciones = tirar(heridas).sort((a, b) => a - b)
  const salvadas = salvaciones.filter(d => p.salva !== null && d >= p.salva).length
  return { salvaciones, salvadas, perdidas: danar(blanco, previas, heridas - salvadas + devastadoras, p) }
}

/** La unidad tras perder esa cantidad de heridas. */
export function conPerdidas(u: UnidadEnMesa, her: number, perdidas: number): UnidadEnMesa {
  if (perdidas <= 0) return u
  const r = aplicarDano(u, her, Math.min(perdidas, heridasTotales(u, her)))
  return { ...u, ...r, marcas: r.miniaturas === 0 && estaViva(u) ? [...u.marcas, 'destruida'] : u.marcas }
}
