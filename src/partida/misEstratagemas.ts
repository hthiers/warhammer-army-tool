import type { Estratagema } from '../types'
import type { Fase, Lado, UnidadEnMesa } from '../types/tablero'
import { FACCIONES_MAP } from '../data/facciones'
import { ESTRATAGEMAS_UNIVERSALES } from '../data/estratagemasUniversales'
import { enCampo } from '../engine/ataque'
import { resolverUnidad } from '../engine/informe'
import { estaHecha } from './fases'
import { momento } from './estratagemasIA'
import type { EstratagemaUsada, Partida } from './tipos'

// ─── Tus estratagemas ────────────────────────────────────────────────────────
//
// Lee «cuándo» y «blanco» de las fichas para decir cuáles calzan con este momento. Lo que
// no se puede saber del texto (si acaban de elegirte como blanco, por ejemplo) lo decides
// tú: por eso orienta y no bloquea por claves.

const FASES: Fase[] = ['mando', 'movimiento', 'disparo', 'carga', 'combate']

export interface Ventana {
  fase: Fase
  turno: Lado | 'ambos'
}

export function ventanasDe(cuando: string): Ventana[] {
  if (/cualquier fase/i.test(cuando)) return FASES.map(fase => ({ fase, turno: 'ambos' }))
  // «Fase de disparo o combate» nombra la segunda sin repetir «fase de».
  const texto = cuando.toLowerCase().replace(/(fase de \S+) o combate/, '$1 o fase de combate')
  return FASES.flatMap(fase => {
    const m = texto.match(new RegExp(`(tu |la )?fase de ${fase}( del oponente| de tu oponente)?`))
    if (!m) return []
    const turno = m[2] ? 'oponente' : m[1] === 'tu ' ? 'propio' : fase === 'combate' || (fase === 'mando' && texto.startsWith('en la ')) ? 'ambos' : 'propio'
    return [{ fase, turno } as Ventana]
  })
}

const simple = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()

/** Claves que las fichas escriben de otra forma. */
const ALIAS: Record<string, string[]> = { VUELO: ['VOLADORA', 'VOLAR'], VOLAR: ['VOLADORA', 'VOLAR'] }
const DE_FACCION = new Set(['ADEPTUS ASTARTES', 'NECRONES', 'IMPERIUM'])

function nombraA(texto: string, u: UnidadEnMesa): boolean {
  const p = resolverUnidad(u)
  if (!p) return false
  const claves = p.palabrasClave.map(simple).filter(k => !DE_FACCION.has(k))
  const veterana = u.unidadId === 'veteranosVanguardia' ? ['DE VANGUARDIA', 'VET. VANGUARDIA'] : []
  return [...claves.flatMap(k => ALIAS[k] ?? [k]), ...veterana].some(k => texto.includes(k))
}

/** Unidades que podrían ser su blanco, según las claves que nombra. */
function candidatas(p: Partida, e: Estratagema): UnidadEnMesa[] {
  const excluye = (e.blanco.match(/\(?salvo[^).]*/i)?.[0] ?? '') + (e.blanco.match(/\(no [^)]*/i)?.[0] ?? '')
  // Solo las mayúsculas del libro son claves.
  const pide = simple(e.blanco.replace(excluye, '').match(/\p{Lu}[\p{Lu}.]+(?:\s+(?:DE\s+)?\p{Lu}[\p{Lu}.]+)*/gu)?.join(' | ') ?? '')
  const conClaves = pide.split(/ \| /).some(k => k && !DE_FACCION.has(k))
  const sinActuar = /no (se (haya )?)?elegid|no se haya elegido/i.test(e.blanco)
  const enReserva = /reservas/i.test(e.blanco)
  const ahora = momento(p)
  return p.mesa.unidades.filter(
    u =>
      u.bando === 'propio' &&
      (enReserva ? u.marcas.includes('en_reserva') : enCampo(u)) &&
      !u.marcas.includes('acobardada') &&
      (!conClaves || nombraA(pide, u)) &&
      !(excluye && nombraA(simple(excluye), u)) &&
      !(sinActuar && estaHecha(p.juego.estadoFase[u.instanciaId])) &&
      !(p.juego.estratagemas ?? []).some(x => x.lado === 'propio' && x.unidadId === u.instanciaId && x.momento === ahora)
  )
}

export interface MiEstratagema {
  e: Estratagema
  /** Calza con la fase y el turno actuales. */
  ahora: boolean
  /** Por qué no se puede usar, si no se puede. */
  motivo: string | null
  unidades: UnidadEnMesa[]
}

export function misEstratagemas(p: Partida): MiEstratagema[] {
  const ej = p.preparacion.ejercito
  const deFaccion = ej ? ej.destacamentos.flatMap(d => FACCIONES_MAP[ej.faccionId]?.estratagemas[d] ?? []) : []
  const vistas = new Set<string>()
  const usadas = (p.juego.estratagemas ?? []).filter(x => x.lado === 'propio')
  return [...deFaccion, ...ESTRATAGEMAS_UNIVERSALES]
    .filter(e => !vistas.has(e.id) && vistas.add(e.id))
    .map(e => {
      const ahora = ventanasDe(e.cuando).some(
        v => v.fase === p.juego.fase && (v.turno === 'ambos' || v.turno === p.juego.turnoDe)
      )
      const unidades = candidatas(p, e)
      const motivo = usadas.some(x => x.id === e.id && x.momento === momento(p))
        ? 'Ya la usaste en esta fase.'
        : p.juego.ronda === 1 && /durante la primera ronda/i.test(e.restricciones ?? '')
          ? 'No se puede usar en la primera ronda.'
        : /por batalla/i.test(e.restricciones ?? '') && usadas.some(x => x.id === e.id)
          ? 'Ya la usaste en esta batalla.'
          : p.juego.pm.propio < e.pm
            ? `Te faltan PM: cuesta ${e.pm} y tienes ${p.juego.pm.propio}.`
            : unidades.length === 0
              ? 'Ninguna de tus unidades cumple con el blanco.'
              : null
      return { e, ahora, motivo, unidades }
    })
}

export function usoDe(p: Partida, e: Estratagema, u: UnidadEnMesa): EstratagemaUsada {
  return {
    id: e.id,
    nombre: e.nombre,
    pm: e.pm,
    efecto: e.efecto,
    unidadId: u.instanciaId,
    momento: momento(p),
    lado: 'propio',
  }
}

/** Las tuyas que siguen en efecto sobre una unidad, para recordártelas en los ataques. */
export function vigentesEn(p: Partida, unidadId: string): EstratagemaUsada[] {
  const { ronda, turnoDe } = p.juego
  return (p.juego.estratagemas ?? []).filter(
    x =>
      x.lado === 'propio' &&
      x.unidadId === unidadId &&
      (x.momento === momento(p) || (/final del turno/i.test(x.efecto) && x.momento.startsWith(`${ronda}-${turnoDe}-`)))
  )
}
