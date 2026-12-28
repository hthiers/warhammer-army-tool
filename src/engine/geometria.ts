import type {
  Lado,
  ObjetivoMesa,
  Pulgadas,
  Punto,
  Rol,
  Terreno,
  UnidadEnMesa,
  ZonaDespliegue,
} from '../types/tablero'

// ─── Motor de geometría ───────────────────────────────────────────────────────
//
// Funciones puras, sin React. Todo lo que el asistente NO debe calcular por su
// cuenta se resuelve acá: distancias, línea de visión, cobertura y control de
// objetivos. Ver design/plan-implementacion.md § 2.

/** Distancia entre centros, sin descontar huellas. */
export function distanciaEntrePuntos(a: Punto, b: Punto): Pulgadas {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Distancia entre unidades: centro a centro menos ambas huellas, con piso en 0.
 * Equivale a medir de peana más cercana a peana más cercana.
 */
export function distancia(a: UnidadEnMesa, b: UnidadEnMesa): Pulgadas {
  const bruta = distanciaEntrePuntos(a.pos, b.pos) - a.radio - b.radio
  return Math.max(0, redondear(bruta))
}

/** Distancia de una unidad a un punto (p. ej. un marcador de objetivo). */
export function distanciaAPunto(u: UnidadEnMesa, p: Punto): Pulgadas {
  return Math.max(0, redondear(distanciaEntrePuntos(u.pos, p) - u.radio))
}

function redondear(n: Pulgadas): Pulgadas {
  return Math.round(n * 10) / 10
}

// ─── Polígonos ────────────────────────────────────────────────────────────────

/** Ray casting horizontal. Los vértices se asumen en orden, cerrando implícitamente. */
export function puntoEnPoligono(p: Punto, poligono: Punto[]): boolean {
  let dentro = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const vi = poligono[i]
    const vj = poligono[j]
    const cruza = vi.y > p.y !== vj.y > p.y
    if (cruza && p.x < ((vj.x - vi.x) * (p.y - vi.y)) / (vj.y - vi.y) + vi.x) {
      dentro = !dentro
    }
  }
  return dentro
}

export function aSegmento(p: Punto, a: Punto, b: Punto): Pulgadas {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  if (l2 === 0) return distanciaEntrePuntos(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2))
  return distanciaEntrePuntos(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
}

/** ¿Un círculo en ese punto toca el polígono? */
export function tocaPoligono(c: Punto, radio: Pulgadas, poligono: Punto[]): boolean {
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

function orientacion(a: Punto, b: Punto, c: Punto): number {
  return (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y)
}

/** Intersección de segmentos, ignorando el caso degenerado de colinealidad. */
function segmentosSeCruzan(p1: Punto, p2: Punto, p3: Punto, p4: Punto): boolean {
  const o1 = orientacion(p1, p2, p3)
  const o2 = orientacion(p1, p2, p4)
  const o3 = orientacion(p3, p4, p1)
  const o4 = orientacion(p3, p4, p2)
  return o1 * o2 < 0 && o3 * o4 < 0
}

function segmentoCruzaPoligono(a: Punto, b: Punto, poligono: Punto[]): boolean {
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    if (segmentosSeCruzan(a, b, poligono[j], poligono[i])) return true
  }
  return false
}

// ─── Línea de visión y cobertura ──────────────────────────────────────────────

/**
 * Dos puntos se ven si la recta entre ellos no cruza un área de terreno, sin contar las
 * áreas donde está alguno de los dos (13.10).
 */
export function lineaDeVisionPuntos(a: Punto, b: Punto, terreno: Terreno[]): boolean {
  return despejada(a, b, estorban(a, b, terreno))
}

const areaDe = (t: Terreno) => t.areaId ?? t.id

/** Áreas que pueden tapar la vista entre dos unidades, con `margen` para lo ancho de sus fichas. */
function estorban(a: Punto, b: Punto, terreno: Terreno[], margen = 0): Terreno[] {
  // Varias piezas pueden formar una sola área: estar en una es estar en todas.
  const dentro = new Set(terreno.filter(t => puntoEnPoligono(a, t.poligono) || puntoEnPoligono(b, t.poligono)).map(areaDe))
  const x0 = Math.min(a.x, b.x) - margen
  const x1 = Math.max(a.x, b.x) + margen
  const y0 = Math.min(a.y, b.y) - margen
  const y1 = Math.max(a.y, b.y) + margen
  // Lo que queda entero a un lado de las dos no puede estorbar.
  const alLado = ({ poligono }: Terreno) =>
    poligono.every(v => v.x < x0) || poligono.every(v => v.x > x1) || poligono.every(v => v.y < y0) || poligono.every(v => v.y > y1)
  return terreno.filter(t => t.bloqueaLdV && !dentro.has(areaDe(t)) && !alLado(t))
}

const despejada = (a: Punto, b: Punto, piezas: Terreno[]) => !piezas.some(t => segmentoCruzaPoligono(a, b, t.poligono))

/** El centro de la ficha y ocho puntos hacia su borde: dónde puede haber miniaturas. */
function puntosDe(u: UnidadEnMesa): Punto[] {
  const r = u.radio * 0.75
  const borde = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)
  return [u.pos, ...borde.map(a => ({ x: u.pos.x + Math.cos(a) * r, y: u.pos.y + Math.sin(a) * r }))]
}

/** Hay visión si alguna recta entre las dos fichas pasa: basta con que alguien vea a alguien. */
export function lineaDeVision(a: UnidadEnMesa, b: UnidadEnMesa, terreno: Terreno[]): boolean {
  const piezas = estorban(a.pos, b.pos, terreno, Math.max(a.radio, b.radio))
  if (piezas.length === 0 || despejada(a.pos, b.pos, piezas)) return true
  const hasta = puntosDe(b)
  return puntosDe(a).some(p => hasta.some(q => despejada(p, q, piezas)))
}

/** ¿El terreno tapa la mitad o más de la ficha `b` vista desde `a`? */
export function tapadaAMedias(a: UnidadEnMesa, b: UnidadEnMesa, terreno: Terreno[]): boolean {
  const piezas = estorban(a.pos, b.pos, terreno, Math.max(a.radio, b.radio))
  if (piezas.length === 0) return false
  const tapados = puntosDe(b).filter(q => !despejada(a.pos, q, piezas)).length
  return tapados * 2 >= 9
}

/** Está en un área de terreno con algún elemento denso. */
export function enAreaDensa(u: UnidadEnMesa, terreno: Terreno[]): boolean {
  const areas = new Set(terreno.filter(t => t.esDenso).map(areaDe))
  return terreno.some(t => areas.has(areaDe(t)) && puntoEnPoligono(u.pos, t.poligono))
}

export function enCobertura(u: UnidadEnMesa, terreno: Terreno[]): boolean {
  return terreno.some(t => t.daCobertura && puntoEnPoligono(u.pos, t.poligono))
}

// ─── Zonas de despliegue ──────────────────────────────────────────────────────

/** Si el centro de la unidad cae dentro de la zona. Aproximación deliberada: no
 *  comprueba que toda la huella esté contenida. */
export function enZonaDespliegue(u: UnidadEnMesa, zona: ZonaDespliegue): boolean {
  return puntoEnPoligono(u.pos, zona.poligono)
}

/** Rol de la zona que contiene a la unidad, o `null` si está en tierra de nadie. */
export function zonaDe(u: UnidadEnMesa, zonas: ZonaDespliegue[]): Rol | null {
  return zonas.find(z => enZonaDespliegue(u, z))?.rol ?? null
}

// ─── Objetivos ────────────────────────────────────────────────────────────────

/** Alcance de un marcador, en las mesas sin terreno cargado. */
const RANGO_MARCADOR: Pulgadas = 3

/** El área de terreno que es el objetivo (14.01); vacía si solo hay un marcador. */
export function areaDeObjetivo(o: ObjetivoMesa, terreno: Terreno[]): Punto[][] {
  const pieza = terreno.find(t => puntoEnPoligono(o.pos, t.poligono))
  return pieza ? terreno.filter(t => areaDe(t) === areaDe(pieza)).map(t => t.poligono) : []
}

/** Pulgadas que le faltan a la unidad para tocar el objetivo; 0 si ya tiene a alguien en él. */
export function faltaParaObjetivo(u: UnidadEnMesa, o: ObjetivoMesa, terreno: Terreno[]): Pulgadas {
  const area = areaDeObjetivo(o, terreno)
  if (area.length === 0) return Math.max(0, distanciaAPunto(u, o.pos) - RANGO_MARCADOR)
  if (area.some(p => tocaPoligono(u.pos, u.radio, p))) return 0
  return Math.min(...area.flatMap(p => p.map((v, i) => aSegmento(u.pos, v, p[(i + 1) % p.length])))) - u.radio
}

export const enObjetivo = (u: UnidadEnMesa, o: ObjetivoMesa, terreno: Terreno[]) => faltaParaObjetivo(u, o, terreno) <= 0

/**
 * Qué parte de la unidad está en el objetivo, de 0 a 1. Solo cuentan las miniaturas dentro
 * del área (14.02), y la ficha no dice dónde está cada una: se reparten parejo en ella.
 */
export function parteEnObjetivo(u: UnidadEnMesa, o: ObjetivoMesa, terreno: Terreno[]): number {
  if (!enObjetivo(u, o, terreno)) return 0
  const area = areaDeObjetivo(o, terreno)
  if (area.length === 0 || u.miniaturas <= 1) return 1
  const anillo = (n: number, r: number) =>
    Array.from({ length: n }, (_, k) => (k * 2 * Math.PI) / n).map(a => ({ x: u.pos.x + Math.cos(a) * r, y: u.pos.y + Math.sin(a) * r }))
  const puntos = [u.pos, ...anillo(6, u.radio * 0.45), ...anillo(12, u.radio * 0.85)]
  const dentro = puntos.filter(q => area.some(p => puntoEnPoligono(q, p))).length / puntos.length
  return Math.max(1, Math.round(dentro * u.miniaturas)) / u.miniaturas
}

/** Zona de amenaza: a 2" o menos, dos unidades enemigas están trabadas
 *  (rules/01-movimiento.md, 03.04). */
export const ZONA_AMENAZA: Pulgadas = 2
/** Lo más cerca que se puede terminar un movimiento sin quedar trabada. */
export const FUERA_DE_AMENAZA: Pulgadas = 2.1

export interface ControlObjetivo {
  propio: number
  oponente: number
  controlaA: Lado | null
  /** Unidades con alguna miniatura en él. */
  dentro: UnidadEnMesa[]
}

/**
 * Control de objetivo: suma el OC de las miniaturas que están en él. Controla el bando con
 * más OC; empate a cero o empate entre bandos deja el objetivo sin control. `ocDe` da el de
 * la unidad completa.
 */
export function controlObjetivo(
  objetivo: ObjetivoMesa,
  unidades: UnidadEnMesa[],
  ocDe: (u: UnidadEnMesa) => number,
  terreno: Terreno[]
): ControlObjetivo {
  const dentro = unidades.filter(u => !u.marcas.includes('destruida') && !u.marcas.includes('en_reserva') && enObjetivo(u, objetivo, terreno))

  let propio = 0
  let oponente = 0
  for (const u of dentro) {
    // Acobardada: su CO pasa a "-" (rules/03-ronda-y-fases.md, 01.07).
    if (u.marcas.includes('acobardada')) continue
    const oc = Math.ceil(ocDe(u) * parteEnObjetivo(u, objetivo, terreno) - 1e-9)
    if (u.bando === 'propio') propio += oc
    else oponente += oc
  }

  const controlaA: Lado | null =
    propio > oponente ? 'propio' : oponente > propio ? 'oponente' : null

  return { propio, oponente, controlaA, dentro }
}

// ─── Parseo de perfiles ───────────────────────────────────────────────────────

/**
 * Convierte un rango de arma (`24"`) o un movimiento (`5"`) a pulgadas.
 * Devuelve `'combate'` para armas cuerpo a cuerpo y `null` si no se reconoce.
 */
export function pulgadasDePerfil(valor: string): Pulgadas | 'combate' | null {
  const limpio = valor.trim()
  if (/combate|melee/i.test(limpio)) return 'combate'
  const m = limpio.match(/(\d+(?:[.,]\d+)?)/)
  if (!m) return null
  return parseFloat(m[1].replace(',', '.'))
}

/** Alcance de un arma a distancia. */
export function alcanceArma(rango: string): Pulgadas | 'combate' | null {
  return pulgadasDePerfil(rango)
}

/** Movimiento de una unidad en pulgadas; 0 si el perfil no es numérico. */
export function movimiento(mov: string): Pulgadas {
  const v = pulgadasDePerfil(mov)
  return typeof v === 'number' ? v : 0
}
