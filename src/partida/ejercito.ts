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
    // Las listas anteriores a las unidades adjuntas no dicen quién lidera a quién.
    unidades: unirLideres(FACCIONES_MAP[l.faccionId], l.unidades).map(u => {
      const perfil = FACCIONES_MAP[l.faccionId]?.unidades.find(x => x.id === u.unidadId)
      return { ...u, miniaturas: perfil ? miniaturasPorDefecto(perfil) : u.miniaturas }
    }),
    listaId: l.id,
  }
}

// ─── Líderes y apoyos (19.01) ────────────────────────────────────────────────

export function puedeLiderar(lider: Unidad | undefined, guardaespaldas: Unidad | undefined): boolean {
  return !!guardaespaldas && (lider?.adjunta?.unidades.includes(guardaespaldas.nombre) ?? false)
}

/** ¿Puede unirse a esa entrada? Cada unidad admite un líder, un apoyo y un séquito. */
export function hayLugar(faccion: DatosFaccion, unidades: UnidadDeLista[], lider: UnidadDeLista, destino: UnidadDeLista): boolean {
  const perfil = perfilDe(faccion, lider)
  if (lider.id === destino.id || !puedeLiderar(perfil, perfilDe(faccion, destino))) return false
  const esCripto = (x: UnidadDeLista) => x.lideraA === destino.id && !!perfilDe(faccion, x)?.palabrasClave.includes('Criptecnólogo')
  if (perfil!.adjunta!.rol === 'Séquito' && !unidades.some(esCripto)) return false
  return !unidades.some(
    x => x.id !== lider.id && x.lideraA === destino.id && perfilDe(faccion, x)?.adjunta?.rol === perfil!.adjunta!.rol
  )
}

/** Une a los personajes que aún no tienen unidad decidida a la primera que calce, y suelta
 *  a los que ya no pueden ir donde estaban. El séquito al final: depende de los demás. */
export function unirLideres(faccion: DatosFaccion, unidades: UnidadDeLista[]): UnidadDeLista[] {
  const res = [...unidades]
  const esSequito = (u: UnidadDeLista) => perfilDe(faccion, u)?.adjunta?.rol === 'Séquito'
  const orden = res.map((_, i) => i).sort((a, b) => Number(esSequito(res[a])) - Number(esSequito(res[b])))
  for (const i of orden) {
    const u = res[i]
    if (u.lideraA === null || !perfilDe(faccion, u)?.adjunta) continue
    const actual = res.find(x => x.id === u.lideraA)
    if (actual && hayLugar(faccion, res, u, actual)) continue
    res[i] = { ...u, lideraA: undefined }
    const destino = res.find(x => hayLugar(faccion, res, u, x))
    if (destino) res[i] = { ...u, lideraA: destino.id }
  }
  return res
}
