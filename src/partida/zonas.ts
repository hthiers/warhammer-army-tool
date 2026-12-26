import type { Lado, Pulgadas, Punto, Rol, ZonaDespliegue } from '../types/tablero'
import { rolDeLado } from '../data/tablero/estadoTablero'
import { puntoEnPoligono } from '../engine/geometria'
import type { Partida } from './tipos'

// ─── Zonas de despliegue de la partida ───────────────────────────────────────

/** Separación mínima entre peanas al desplegar. */
export const HOLGURA: Pulgadas = 0.5

export function rolDe(p: Partida, bando: Lado): Rol {
  return rolDeLado(bando, p.preparacion.mision?.rolPropio ?? 'defensor')
}

export function zonaDe(p: Partida, bando: Lado): ZonaDespliegue | undefined {
  const rol = rolDe(p, bando)
  return p.mesa.zonas.find(z => z.rol === rol)
}

export function caja(poligono: Punto[]) {
  const xs = poligono.map(p => p.x)
  const ys = poligono.map(p => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

const DIRECCIONES = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6
  return { x: Math.cos(a), y: Math.sin(a) }
})

/** ¿La peana entera cabe en la zona? Se comprueba el centro y doce puntos del borde,
 *  para que la esquina de una zona escalonada no quede bajo la ficha. */
export function cabeEnZona(c: Punto, r: Pulgadas, zona: Punto[]): boolean {
  return (
    puntoEnPoligono(c, zona) &&
    DIRECCIONES.every(d => puntoEnPoligono({ x: c.x + d.x * r, y: c.y + d.y * r }, zona))
  )
}
