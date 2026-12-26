import type { DatosFaccion, Unidad } from '../types'
import { FACCIONES_MAP } from '../data/facciones'
import { miniaturasPorDefecto } from '../data/tablero/estadoTablero'
import type { EjercitoPartida, ListaEjercito, UnidadDeLista } from './tipos'

// ─── Cálculos sobre una lista de ejército ────────────────────────────────────

/** Presupuesto de Puntos de Destacamento según el tamaño del ejército. Misma regla
 *  que la interfaz clásica (App.tsx). */
export function presupuestoDP(totalPts: number): number {
  if (totalPts <= 1000) return 2
  if (totalPts <= 2000) return 3
  return 4
}

export function perfilDe(faccion: DatosFaccion, u: UnidadDeLista): Unidad | undefined {
  return faccion.unidades.find(x => x.id === u.unidadId)
}

export function puntosDe(faccion: DatosFaccion, unidades: UnidadDeLista[]): number {
  return unidades.reduce((s, u) => s + (perfilDe(faccion, u)?.pts ?? 0), 0)
}

export function dpUsados(faccion: DatosFaccion, destacamentos: string[]): number {
  return destacamentos.reduce((s, id) => s + (faccion.destacamentos.find(d => d.id === id)?.dp ?? 0), 0)
}

/** Copia de la lista para fijarla en una partida. El tamaño sale del perfil y no de la
 *  lista: no se puede elegir, y las listas anteriores al 2026-12-26 lo guardaron mal. */
export function ejercitoDeLista(l: ListaEjercito): EjercitoPartida {
  return {
    faccionId: l.faccionId,
    destacamentos: [...l.destacamentos],
    unidades: l.unidades.map(u => {
      const perfil = FACCIONES_MAP[l.faccionId]?.unidades.find(x => x.id === u.unidadId)
      return { ...u, miniaturas: perfil ? miniaturasPorDefecto(perfil) : u.miniaturas }
    }),
    listaId: l.id,
  }
}
