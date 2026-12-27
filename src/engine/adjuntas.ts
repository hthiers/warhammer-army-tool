import type { Arma, Unidad } from '../types'
import type { UnidadEnMesa } from '../types/tablero'
import { FACCIONES_MAP } from '../data/facciones'
import { grupoEnTurno, minisGuardaespaldas } from './heridas'

// ─── Unidades adjuntas (19) ──────────────────────────────────────────────────
//
// En la mesa son una sola ficha. Su perfil se arma juntando los de sus componentes: así
// todo lo que ya pregunta por el perfil de una unidad funciona igual con un líder dentro.

const perfilPorId = (u: UnidadEnMesa, unidadId: string) => FACCIONES_MAP[u.faccionId]?.unidades.find(x => x.id === unidadId)

export interface Componente {
  perfil: Unidad
  miniaturas: number
  iniciales: number
  /** Heridas de su miniatura herida, o su HER. */
  restan: number
}

/** La guardaespaldas y sus personajes, también los eliminados. */
export function componentesDe(u: UnidadEnMesa): Componente[] {
  const base = perfilPorId(u, u.unidadId)
  if (!base) return []
  const adjuntos = u.adjuntos ?? []
  const iniciales = (u.miniaturasIniciales ?? u.miniaturas) - adjuntos.reduce((s, a) => s + a.iniciales, 0)
  return [
    { perfil: base, miniaturas: minisGuardaespaldas(u), iniciales, restan: u.heridasRestantes ?? base.stats.HER },
    ...adjuntos.flatMap(a => {
      const perfil = perfilPorId(u, a.unidadId)
      if (!perfil) return []
      // Con el Orbe no lleva la flecha, y su otra arma es la de combate.
      const lleva = a.orbe === undefined ? perfil : { ...perfil, distancia: [] }
      return [{ perfil: lleva, miniaturas: a.miniaturas, iniciales: a.iniciales, restan: a.heridasRestantes }]
    }),
  ]
}

/** Perfil de las miniaturas que reciben el próximo daño: con esa salvación se tira. */
export function perfilEnTurno(u: UnidadEnMesa): Unidad | undefined {
  const base = perfilPorId(u, u.unidadId)
  if (!base || !u.adjuntos?.length) return base
  const { indice } = grupoEnTurno(u, base.stats.HER)
  return indice === 0 ? base : perfilPorId(u, u.adjuntos[indice - 1].unidadId)
}

/** Control de objetivo de toda la unidad. */
export function ocDe(u: UnidadEnMesa): number {
  return componentesDe(u).reduce((s, c) => s + c.perfil.stats.OC * c.miniaturas, 0)
}

const unicos = <T,>(xs: T[], clave: (x: T) => unknown) => [...new Map(xs.map(x => [clave(x), x])).values()]

function armasDeTodos<A extends Arma>(cs: Componente[], cuales: (p: Unidad) => A[]): A[] {
  // También las de los eliminados, sin miniaturas: el resto del motor las cita por índice.
  return cs.flatMap((c, k) =>
    cuales(c.perfil).map(a => ({
      ...a,
      nombre: k === 0 ? a.nombre : `${a.nombre} (${c.perfil.nombre})`,
      portador: k,
      minis: c.miniaturas,
    }))
  )
}

function juntar(u: UnidadEnMesa): Unidad | undefined {
  const cs = componentesDe(u)
  if (cs.length === 0) return undefined
  const base = cs[0].perfil
  const vivos = cs.filter(c => c.miniaturas > 0)
  const quedan = (vivos.length > 0 ? vivos : cs).map(c => c.perfil)
  const tropa = quedan.filter(p => !p.palabrasClave.includes('Personaje'))
  const mejor = (k: 'LID' | 'MOV') => quedan.map(p => p.stats[k]).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))[0]
  const enTurno = perfilEnTurno(u) ?? base
  return {
    ...base,
    nombre: quedan.map(p => p.nombre).join(' + '),
    rolIA: quedan[0].rolIA,
    pts: cs.reduce((s, c) => s + c.perfil.pts, 0),
    palabrasClave: [...new Set(quedan.flatMap(p => p.palabrasClave))],
    stats: {
      // Se mueve junta: al paso de la más lenta.
      MOV: mejor('MOV'),
      // La de las guardaespaldas mientras quede alguna (19.02).
      RES: Math.max(...(tropa.length > 0 ? tropa : quedan).map(p => p.stats.RES)),
      HER: base.stats.HER,
      SALV: enTurno.stats.SALV,
      INV: enTurno.stats.INV,
      // Basta igualar alguno de sus atributos (01.06).
      LID: mejor('LID'),
      OC: quedan[0].stats.OC,
    },
    distancia: armasDeTodos(cs, p => p.distancia),
    combate: armasDeTodos(cs, p => p.combate),
    habilidades: unicos(quedan.flatMap(p => p.habilidades), h => h.nombre),
    bonos: quedan.flatMap(p => p.bonos ?? []),
    permisos: Object.assign({}, ...quedan.map(p => p.permisos ?? {})),
    adjunta: undefined,
  }
}

const guardados = new Map<string, Unidad | undefined>()

/** Perfil de la unidad; si lleva personajes unidos, el de todos juntos. */
export function resolverUnidad(u: UnidadEnMesa): Unidad | undefined {
  if (!u.adjuntos?.length) return perfilPorId(u, u.unidadId)
  // El perfil solo cambia cuando cae un componente o cambia cuántos quedan.
  const clave = [u.faccionId, u.unidadId, u.miniaturas, ...u.adjuntos.map(a => `${a.unidadId}:${a.miniaturas}:${a.orbe !== undefined}`)].join('|')
  if (!guardados.has(clave)) guardados.set(clave, juntar(u))
  return guardados.get(clave)
}
