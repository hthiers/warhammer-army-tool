import type { ListaEjercito } from './tipos'
import type { EstadoPartida } from './reducer'

// ─── Guardado en localStorage ────────────────────────────────────────────────
//
// La partida en curso (con su historial, para que deshacer sobreviva a cerrar la
// app) y las listas guardadas van en claves separadas: abandonar una partida no
// toca las listas.
//
// Versionado: si cambia la forma de `Partida`, se sube VERSION y se agrega una
// migración en `migrar`. Una versión desconocida se descarta en vez de romper.

const CLAVE_PARTIDA = 'wh40k-partida'
const CLAVE_LISTAS = 'wh40k-listas'
const VERSION = 1

interface Guardado<T> {
  version: number
  datos: T
}

function leer<T>(clave: string): T | null {
  try {
    const crudo = localStorage.getItem(clave)
    if (!crudo) return null
    const g = JSON.parse(crudo) as Guardado<T>
    return migrar(g)
  } catch {
    return null
  }
}

function escribir<T>(clave: string, datos: T): void {
  try {
    const g: Guardado<T> = { version: VERSION, datos }
    localStorage.setItem(clave, JSON.stringify(g))
  } catch {
    // Cuota excedida: se pierde el guardado, no la partida en pantalla.
  }
}

function migrar<T>(g: Guardado<T>): T | null {
  if (g.version === VERSION) return g.datos
  return null
}

export function cargarPartida(): EstadoPartida {
  return leer<EstadoPartida>(CLAVE_PARTIDA) ?? { partida: null, historial: [] }
}

export function guardarPartida(estado: EstadoPartida): void {
  if (!estado.partida) {
    localStorage.removeItem(CLAVE_PARTIDA)
    return
  }
  escribir(CLAVE_PARTIDA, estado)
}

export function cargarListas(): ListaEjercito[] {
  return leer<ListaEjercito[]>(CLAVE_LISTAS) ?? []
}

export function guardarListas(listas: ListaEjercito[]): void {
  escribir(CLAVE_LISTAS, listas)
}
