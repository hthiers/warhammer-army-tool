import type { Punto } from '../../types/tablero'
import { MESA_ALTO, MESA_ANCHO } from '../../types/tablero'

// ─── Cámara del mapa ──────────────────────────────────────────────────────────
//
// Una sola transformación afín de mundo (pulgadas, y hacia arriba) a pantalla
// (px CSS, y hacia abajo). Se compone de dos partes:
//
//   asiento: gira la mesa para que tu borde quede abajo (o a la izquierda)
//   cámara:  zoom y paneo
//
// Los toques pasan por la inversa. La lógica del juego sigue en pulgadas y no se
// entera de cómo se está mirando la mesa.

/** Matriz afín en el orden de SVG: x' = a·x + c·y + e ; y' = b·x + d·y + f. */
export type Matriz = [number, number, number, number, number, number]

export function aplicar(m: Matriz, p: Punto): Punto {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] }
}

/** `componer(m1, m2)` aplica primero m2 y después m1. */
export function componer(m1: Matriz, m2: Matriz): Matriz {
  const [a1, b1, c1, d1, e1, f1] = m1
  const [a2, b2, c2, d2, e2, f2] = m2
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ]
}

export function invertir(m: Matriz): Matriz {
  const [a, b, c, d, e, f] = m
  const det = a * d - b * c
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}

export function aSvg(m: Matriz): string {
  return `matrix(${m.join(' ')})`
}

/** Hacia dónde mira el jugador en pantalla. */
export type Asiento = 'abajo' | 'izquierda'

export interface Vista {
  /** Matriz mundo → vista (en pulgadas, y hacia abajo). */
  matriz: Matriz
  ancho: number
  alto: number
}

/**
 * Matriz de asiento.
 *
 * - `verDesdeDefensor`: la mesa se dibuja con el borde del defensor abajo. Si el
 *   jugador es atacante y `girar` está activo, se rota 180° para que su borde
 *   también quede abajo.
 * - `asiento: 'izquierda'`: rota 90° en sentido horario después de lo anterior,
 *   para aprovechar una pantalla horizontal con tu borde a la izquierda.
 */
export function vistaDeAsiento(opts: { tuBordeArriba: boolean; asiento: Asiento }): Vista {
  // Base: defensor abajo. Solo se invierte la y.
  const base: Matriz = opts.tuBordeArriba
    ? [-1, 0, 0, 1, MESA_ANCHO, 0] // 180°: x' = 44 − x, y' = y
    : [1, 0, 0, -1, 0, MESA_ALTO] // x' = x, y' = 60 − y

  if (opts.asiento === 'abajo') return { matriz: base, ancho: MESA_ANCHO, alto: MESA_ALTO }

  // Abajo → izquierda: x'' = 60 − y', y'' = x'
  const giro: Matriz = [0, 1, -1, 0, MESA_ALTO, 0]
  return { matriz: componer(giro, base), ancho: MESA_ALTO, alto: MESA_ANCHO }
}

export interface Camara {
  escala: number
  tx: number
  ty: number
}

export function matrizCamara(c: Camara): Matriz {
  return [c.escala, 0, 0, c.escala, c.tx, c.ty]
}

/** Encuadra la mesa completa en el contenedor, con un pequeño margen. */
export function encuadrar(vista: Vista, ancho: number, alto: number, margen = 12): Camara {
  const escala = Math.min((ancho - margen * 2) / vista.ancho, (alto - margen * 2) / vista.alto)
  return {
    escala,
    tx: (ancho - vista.ancho * escala) / 2,
    ty: (alto - vista.alto * escala) / 2,
  }
}

/** Zoom alrededor de un punto de pantalla, que queda fijo. */
export function zoomEn(c: Camara, pantalla: Punto, nuevaEscala: number): Camara {
  const vx = (pantalla.x - c.tx) / c.escala
  const vy = (pantalla.y - c.ty) / c.escala
  return { escala: nuevaEscala, tx: pantalla.x - vx * nuevaEscala, ty: pantalla.y - vy * nuevaEscala }
}
