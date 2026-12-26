import type { Lado, MedidasMesa, Punto, Rol, UnidadEnMesa, ZonaDespliegue } from '../types/tablero'
import { FACCIONES_MAP } from '../data/facciones'
import { radioPorMiniaturas, rolDeLado } from '../data/tablero/estadoTablero'
import { puntoEnPoligono } from '../engine/geometria'
import type { EjercitoPartida, Partida } from './tipos'

// ─── Despliegue inicial ──────────────────────────────────────────────────────
//
// Coloca cada ejército dentro de su zona, sin superponer fichas, empezando por el
// borde propio. Es un punto de partida: tú ajustas las tuyas arrastrando; las de la
// IA quedan como las propone.

/** Separación mínima entre peanas al desplegar, en pulgadas. */
const HOLGURA = 0.5
const PASO_BUSQUEDA = 0.5

function unidadesDe(e: EjercitoPartida, bando: Lado): UnidadEnMesa[] {
  const faccion = FACCIONES_MAP[e.faccionId]
  if (!faccion) return []
  return e.unidades.flatMap(u => {
    const perfil = faccion.unidades.find(x => x.id === u.unidadId)
    if (!perfil) return []
    return [
      {
        // Con prefijo de bando: una misma lista puede jugar en los dos lados.
        instanciaId: `${bando}-${u.id}`,
        unidadId: u.unidadId,
        faccionId: e.faccionId,
        bando,
        pos: { x: 0, y: 0 },
        radio: radioPorMiniaturas(u.miniaturas),
        miniaturas: u.miniaturas,
        miniaturasIniciales: u.miniaturas,
        heridasRestantes: perfil.stats.HER,
        marcas: [],
      },
    ]
  })
}

function caja(poligono: Punto[]) {
  const xs = poligono.map(p => p.x)
  const ys = poligono.map(p => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** ¿La peana entera cabe en la zona? Se comprueba el centro y cuatro bordes. */
function cabeEnZona(c: Punto, r: number, zona: Punto[]): boolean {
  return [c, { x: c.x + r, y: c.y }, { x: c.x - r, y: c.y }, { x: c.x, y: c.y + r }, { x: c.x, y: c.y - r }].every(p =>
    puntoEnPoligono(p, zona)
  )
}

/**
 * Recorre la zona en filas desde tu borde hacia el centro, de izquierda a derecha,
 * y pone cada ficha en el primer hueco libre. Las más grandes van primero, para que
 * las chicas rellenen.
 */
function colocarEnZona(unidades: UnidadEnMesa[], zona: ZonaDespliegue, medidas: MedidasMesa): UnidadEnMesa[] {
  const { x0, x1, y0, y1 } = caja(zona.poligono)
  const desdeAbajo = zona.rol === 'defensor'
  const puestas: UnidadEnMesa[] = []
  const orden = [...unidades].sort((a, b) => b.radio - a.radio)

  for (const u of orden) {
    let pos: Punto | null = null
    const r = u.radio
    for (let k = 0; !pos && k * PASO_BUSQUEDA <= y1 - y0; k++) {
      const y = desdeAbajo ? y0 + r + HOLGURA + k * PASO_BUSQUEDA : y1 - r - HOLGURA - k * PASO_BUSQUEDA
      for (let x = x0 + r + HOLGURA; x <= x1 - r - HOLGURA; x += PASO_BUSQUEDA) {
        const c = { x, y }
        if (!cabeEnZona(c, r, zona.poligono)) continue
        const choca = puestas.some(o => Math.hypot(o.pos.x - x, o.pos.y - y) < o.radio + r + HOLGURA)
        if (!choca) {
          pos = c
          break
        }
      }
    }
    // Sin hueco (zona llena): al centro de tu borde; se ajusta a mano.
    puestas.push({ ...u, pos: pos ?? { x: medidas.ancho / 2, y: desdeAbajo ? y0 + r : y1 - r } })
  }
  // Devuelve en el orden de la lista, no en el de colocación.
  return unidades.map(u => puestas.find(p => p.instanciaId === u.instanciaId)!)
}

function zonaDe(p: Partida, bando: Lado): ZonaDespliegue | undefined {
  const rol: Rol = rolDeLado(bando, p.preparacion.mision?.rolPropio ?? 'defensor')
  return p.mesa.zonas.find(z => z.rol === rol)
}

/** Ambos ejércitos desplegados en sus zonas. */
export function desplegarTodo(p: Partida): UnidadEnMesa[] {
  const { ejercito, enemigo } = p.preparacion
  const res: UnidadEnMesa[] = []
  for (const [e, bando] of [
    [ejercito, 'propio'],
    [enemigo, 'oponente'],
  ] as const) {
    if (!e) continue
    const zona = zonaDe(p, bando)
    const us = unidadesDe(e, bando)
    res.push(...(zona ? colocarEnZona(us, zona, p.mesa.medidas) : us))
  }
  return res
}

/** Ids de tus unidades cuyo centro quedó fuera de tu zona. */
export function fueraDeZona(p: Partida): string[] {
  const zona = zonaDe(p, 'propio')
  if (!zona) return []
  return p.mesa.unidades
    .filter(u => u.bando === 'propio' && !puntoEnPoligono(u.pos, zona.poligono))
    .map(u => u.instanciaId)
}
