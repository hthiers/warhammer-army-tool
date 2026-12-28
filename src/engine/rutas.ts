import type { Unidad } from '../types'
import type { MedidasMesa, Pulgadas, Punto, Terreno, UnidadEnMesa } from '../types/tablero'
import { distanciaEntrePuntos, puntoEnPoligono } from './geometria'

// ─── Moverse entre terreno denso (13.06) ─────────────────────────────────────
//
// Infantería, bestias, enjambres y móviles atraviesan el terreno denso. Los demás lo
// rodean, o vuelan por encima restando 2" (21.03). Una ficha representa a toda la unidad,
// así que las distancias son una ayuda: en la mesa se mide miniatura a miniatura.

/** Lo que cuesta alzar el vuelo. */
export const COSTE_VUELO: Pulgadas = 2

const tiene = (p: Unidad | undefined, clave: RegExp) => p?.palabrasClave.some(k => clave.test(k)) ?? false
export const atraviesaDenso = (p: Unidad | undefined) => tiene(p, /^(infantería|bestias?|enjambres?|móvil)$/i)
/** Las fichas usan «Volar» o «Vuelo». */
export const puedeVolar = (p: Unidad | undefined) => tiene(p, /^(volar|vuelo)$/i)

/** Lo que tiene que caber al pasar: la peana, no la ficha entera de una escuadra. */
export const anchoDePaso = (u: UnidadEnMesa): Pulgadas => (u.miniaturas === 1 ? u.radio : Math.min(u.radio, 1.25))

export function aSegmento(p: Punto, a: Punto, b: Punto): Pulgadas {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  if (l2 === 0) return distanciaEntrePuntos(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2))
  return distanciaEntrePuntos(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
}

/** ¿Un círculo en ese punto toca el polígono? */
function toca(c: Punto, radio: Pulgadas, poligono: Punto[]): boolean {
  // Descarte barato: queda entero a un lado.
  if (
    poligono.every(v => v.x < c.x - radio) ||
    poligono.every(v => v.x > c.x + radio) ||
    poligono.every(v => v.y < c.y - radio) ||
    poligono.every(v => v.y > c.y + radio)
  ) {
    return false
  }
  return puntoEnPoligono(c, poligono) || poligono.some((v, i) => aSegmento(c, v, poligono[(i + 1) % poligono.length]) < radio - 1e-6)
}

export const elementosDensos = (terreno: Terreno[]): Punto[][] => terreno.flatMap(t => t.densos)

export function chocaConDenso(c: Punto, radio: Pulgadas, densos: Punto[][]): boolean {
  return densos.some(d => toca(c, radio, d))
}

interface Obstaculos {
  medidas: MedidasMesa
  densos: Punto[][]
  /** Unidades que no se pueden atravesar. */
  otras?: { pos: Punto; radio: Pulgadas }[]
  /** No busca caminos más largos que esto. */
  tope?: Pulgadas
}

export type Ruta = (hasta: Punto) => Pulgadas

const PASO: Pulgadas = 0.5
const VECINOS = [-2, -1, 0, 1, 2].flatMap(dx =>
  [-2, -1, 0, 1, 2]
    // Ocho direcciones más los saltos de caballo: el rodeo sale a lo más 3 % más largo.
    .filter(dy => (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (dx !== 0 || dy !== 0)) || Math.abs(dx * dy) === 2)
    .map(dy => ({ dx, dy, d: Math.hypot(dx, dy) * PASO }))
)

/** Largo del camino más corto desde un punto rodeando los obstáculos; Infinity si no hay. */
export function rutasDesde(desde: Punto, radio: Pulgadas, { medidas, densos, otras = [], tope = Infinity }: Obstaculos): Ruta {
  // Si parte encima de algo, eso no lo encierra.
  const muros = densos.filter(d => !toca(desde, radio, d))
  const libre = (p: Punto) =>
    p.x >= 0 &&
    p.y >= 0 &&
    p.x <= medidas.ancho &&
    p.y <= medidas.alto &&
    !muros.some(d => toca(p, radio, d)) &&
    otras.every(o => distanciaEntrePuntos(o.pos, p) >= o.radio + radio)
  const columnas = Math.floor(medidas.ancho / PASO) + 1
  const filas = Math.floor(medidas.alto / PASO) + 1
  const punto = (i: number) => ({ x: (i % columnas) * PASO, y: Math.floor(i / columnas) * PASO })
  const abierta = new Map<number, boolean>()
  const estaLibre = (i: number) => {
    if (!abierta.has(i)) abierta.set(i, libre(punto(i)))
    return abierta.get(i)!
  }
  const cerca = (p: Punto) => {
    const c = Math.floor(p.x / PASO)
    const f = Math.floor(p.y / PASO)
    return [[c, f], [c + 1, f], [c, f + 1], [c + 1, f + 1]]
      .filter(([x, y]) => x >= 0 && y >= 0 && x < columnas && y < filas)
      .map(([x, y]) => y * columnas + x)
      .filter(estaLibre)
  }

  const largo = new Float64Array(columnas * filas).fill(Infinity)
  // Cola por tramos de 1/8": cada tramo se vacía antes de pasar al siguiente.
  const cola: number[][] = []
  const poner = (i: number, d: number) => {
    if (d > tope || d >= largo[i] - 1e-9) return
    largo[i] = d
    ;(cola[Math.floor(d * 8)] ??= []).push(i)
  }
  const inundar = () => {
    for (const i of cerca(desde)) poner(i, distanciaEntrePuntos(desde, punto(i)))
    for (let t = 0; t < cola.length; t++) {
      for (const i of cola[t] ?? []) {
        if (Math.floor(largo[i] * 8) < t) continue
        const c = i % columnas
        const f = Math.floor(i / columnas)
        for (const v of VECINOS) {
          const x = c + v.dx
          const y = f + v.dy
          if (x < 0 || y < 0 || x >= columnas || y >= filas) continue
          const j = y * columnas + x
          if (largo[i] + v.d < largo[j] - 1e-9 && estaLibre(j)) poner(j, largo[i] + v.d)
        }
      }
    }
  }
  let lista = false

  return hasta => {
    if (!libre(hasta)) return Infinity
    const recto =
      muros.every(d => !cruza(desde, hasta, radio, d)) &&
      otras.every(o => aSegmento(o.pos, desde, hasta) >= o.radio + radio)
    if (recto) return distanciaEntrePuntos(desde, hasta)
    // Solo se busca si el camino recto no sirve.
    if (!lista) inundar()
    lista = true
    return Math.min(Infinity, ...cerca(hasta).map(i => largo[i] + distanciaEntrePuntos(punto(i), hasta)))
  }
}

/** ¿Un círculo que va de `a` a `b` toca el polígono? */
export function cruza(a: Punto, b: Punto, radio: Pulgadas, poligono: Punto[]): boolean {
  const n = Math.max(1, Math.ceil(distanciaEntrePuntos(a, b) / 0.25))
  return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })).some(p =>
    toca(p, radio, poligono)
  )
}
