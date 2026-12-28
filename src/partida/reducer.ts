import { RETIRA_A_RESERVAS, enReserva, perderReservas } from './reservas'
import { anotarCombate, pasoDe, quienActua, siguientePaso } from './combate'
import type { EstadoTablero, Fase, Lado, MarcaEstado, Punto, UnidadEnMesa } from '../types/tablero'
import { distanciaEntrePuntos } from '../engine/geometria'
import { MESA_ESTANDAR } from '../types/tablero'
import { ZONAS_GENERICAS } from '../data/tablero/layouts'
import { OBJETIVOS_GENERICOS } from '../data/tablero/estadoTablero'
import type { DoctrinaId } from '../data/spacemarines/reglasFaccion'
import { entradasDe } from './registro'
import type {
  AtaqueEnCurso,
  EjercitoPartida,
  EstadoUnidadFase,
  EstratagemaUsada,
  MisionPartida,
  Partida,
  PasoPreparar,
} from './tipos'

// ─── Acciones sobre la partida ───────────────────────────────────────────────
//
// Toda modificación pasa por `reducir`. Las que cambian la partida guardan una
// copia previa en el historial, así deshacer revierte la última acción en
// cualquier etapa. La navegación (cambiar de paso) no se guarda: deshacer no
// debería "volver de pantalla".

export type AccionPartida =
  | { tipo: 'irAPaso'; paso: PasoPreparar }
  | { tipo: 'fijarEjercito'; ejercito: EjercitoPartida }
  | { tipo: 'fijarEnemigo'; enemigo: EjercitoPartida }
  | { tipo: 'fijarMision'; mision: MisionPartida; mesa?: Partial<Partida['mesa']> }
  | { tipo: 'colocarUnidades'; unidades: UnidadEnMesa[] }
  | { tipo: 'moverUnidad'; instanciaId: string; pos: Punto; estado?: EstadoUnidadFase; marca?: MarcaEstado }
  | { tipo: 'actualizarUnidad'; unidad: UnidadEnMesa }
  | {
      tipo: 'marcarEnFase'
      instanciaId: string
      estado: EstadoUnidadFase
      /** Marca que la unidad gana o pierde junto con la acción. */
      marca?: MarcaEstado
      quitar?: MarcaEstado
      /** Cómo quedó, si además perdió heridas. */
      unidad?: UnidadEnMesa
    }
  /** Al desplegar: deja una unidad en reservas, o la devuelve a la mesa. */
  | { tipo: 'reservar'; instanciaId: string; si: boolean }
  | { tipo: 'iniciarAtaque'; atacanteId: string; modo: AtaqueEnCurso['modo'] }
  /** `estratagema`: la que usa la IA al verse elegida como blanco. */
  | { tipo: 'elegirBlanco'; blancoId: string | null; estratagema?: EstratagemaUsada }
  | {
      tipo: 'resolverAtaque'
      blanco: UnidadEnMesa
      atacante: UnidadEnMesa
      usos: number[]
      /** Armas de Disparo Único gastadas en este ataque. */
      unicas: string[]
      resumen: string
      /** Sigue con otro blanco en vez de cerrar. */
      seguir: boolean
    }
  /** Sin nada resuelto, lo cancela; si no, lo da por hecho. */
  | { tipo: 'terminarAtaque' }
  | { tipo: 'comenzarJuego' }
  | { tipo: 'siguienteFase' }
  /** Pasa al siguiente paso de la fase de combate. `sola`: la IA no tenía nada que mover. */
  | { tipo: 'siguientePaso'; sola?: boolean }
  | { tipo: 'sumarPuntos'; lado: Lado; pv?: number; pm?: number }
  | { tipo: 'fijarPlanOponente'; plan: unknown | null; paso?: number }
  /** Una acción de la IA ya hecha en la mesa: un solo paso de deshacer. */
  | {
      tipo: 'resolverIA'
      instanciaId: string
      pos?: Punto
      estado: EstadoUnidadFase
      marca?: MarcaEstado
      quitar?: MarcaEstado
      /** Unidades que cambiaron por heridas. */
      cambios?: UnidadEnMesa[]
      unicas?: string[]
      estratagema?: EstratagemaUsada
    }
  | { tipo: 'reanimarIA'; unidad: UnidadEnMesa; estratagema?: EstratagemaUsada }
  /** Una tuya: descuenta los PM y queda anotada. El efecto lo aplicas tú. */
  | { tipo: 'usarEstratagema'; uso: EstratagemaUsada }
  /** `para`: solo esas unidades (Visión estratégica), sin gastar la de la batalla. */
  | { tipo: 'elegirDoctrina'; doctrina: DoctrinaId; para?: string[] }
  /** Terminaste de mover y la IA puede reaccionar antes de cambiar de fase. */
  | { tipo: 'finMovimiento' }
  | { tipo: 'anotar'; resumen: string; lado: Lado }
  | { tipo: 'terminar' }

/** [PESADA] no sirve el turno en que se despliega (24.16): cuenta como si hubiera movido mucho. */
const RECORRIDO_AL_LLEGAR = 99

const FASES: Fase[] = ['mando', 'movimiento', 'disparo', 'carga', 'combate', 'final']

/** Marcas que solo duran el turno: se limpian al empezar el siguiente turno propio.
 *  `acobardada` no está: dura hasta superar la tirada en su fase de mando. */
const MARCAS_DE_TURNO = new Set(['ha_disparado', 'ha_cargado', 'avanzada', 'retrocedida'])

/** Cuántos pasos atrás se puede deshacer. Basta deshacer la última (decisión de P2);
 *  se guardan algunos más por si se encadenan dos errores. */
export const LIMITE_HISTORIAL = 20

function nuevoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function crearPartida(ahora = new Date()): Partida {
  const iso = ahora.toISOString()
  return {
    id: nuevoId(),
    creada: iso,
    actualizada: iso,
    etapa: 'preparando',
    preparacion: { paso: 'ejercito', ejercito: null, enemigo: null, mision: null },
    mesa: {
      medidas: MESA_ESTANDAR,
      unidades: [],
      objetivos: OBJETIVOS_GENERICOS,
      zonas: ZONAS_GENERICAS,
      piezas: [],
    },
    juego: {
      ronda: 1,
      fase: 'mando',
      turnoDe: 'propio',
      pm: { propio: 0, oponente: 0 },
      pv: { propio: 0, oponente: 0 },
      secundariasActivas: { propio: [], oponente: [] },
      estadoFase: {},
    },
    oponente: { plan: null, paso: 0 },
    bitacora: [],
  }
}

/** Vista de la partida con la forma que esperan el motor y el informe táctico. */
export function estadoTableroDe(p: Partida): EstadoTablero {
  return {
    ronda: p.juego.ronda,
    fase: p.juego.fase,
    turnoDe: p.juego.turnoDe,
    rolPropio: p.preparacion.mision?.rolPropio ?? 'defensor',
    unidades: p.mesa.unidades,
    objetivos: p.mesa.objetivos,
    zonas: p.mesa.zonas,
    piezas: p.mesa.piezas,
    pm: p.juego.pm,
    pv: p.juego.pv,
    secundariasActivas: p.juego.secundariasActivas,
    bitacora: p.bitacora,
  }
}

/** Ambos jugadores obtienen 1 PM en cada fase de mando (rules/03-ronda-y-fases.md). */
function pmBasicos(pm: Record<Lado, number>): Record<Lado, number> {
  return { propio: pm.propio + 1, oponente: pm.oponente + 1 }
}

/** Fase siguiente; tras la final pasa el turno, y cuando vuelve a jugar quien
 *  empieza, sube la ronda. */
function avanzarFase(p: Partida): Partida {
  const i = FASES.indexOf(p.juego.fase)
  if (i < FASES.length - 1) {
    const fase = FASES[i + 1]
    const q: Partida = { ...p, juego: { ...p.juego, fase, estadoFase: {}, ataque: null, reanimadas: [], evento: null, combate: null } }
    return fase === 'combate' ? siguientePaso(q) : q
  }
  const turnoDe: Lado = p.juego.turnoDe === 'propio' ? 'oponente' : 'propio'
  const ronda = turnoDe === primerTurno(p) ? p.juego.ronda + 1 : p.juego.ronda
  if (p.juego.ronda === 3 && ronda === 4) p = perderReservas(p)
  return {
    ...p,
    juego: {
      ...p.juego,
      fase: 'mando',
      turnoDe,
      ronda,
      pm: pmBasicos(p.juego.pm),
      estadoFase: {},
      ataque: null,
      reanimadas: [],
      evento: null,
      recorrido: {},
      doctrina: turnoDe === 'propio' ? null : p.juego.doctrina,
      doctrinaDe: turnoDe === 'propio' ? {} : p.juego.doctrinaDe,
    },
    mesa: {
      ...p.mesa,
      unidades: p.mesa.unidades.map(u =>
        u.bando === turnoDe ? { ...u, marcas: u.marcas.filter(m => !MARCAS_DE_TURNO.has(m)) } : u
      ),
    },
    oponente: { plan: null, paso: 0 },
  }
}

/** El primer turno de cada ronda lo juega siempre el mismo bando, según la misión
 *  (rules/03-ronda-y-fases.md). */
function primerTurno(p: Partida): Lado {
  return p.preparacion.mision?.primero ?? 'propio'
}

/** Turnos jugados por los dos bandos, contando desde 0. */
function turnoDeBatalla(p: Partida): number {
  return p.juego.ronda * 2 + (p.juego.turnoDe === primerTurno(p) ? 0 : 1)
}

/** Las que dispararon en este turno o en el anterior: no pueden estar ocultas (13.09). */
export function reveladasEn(p: Partida): string[] {
  const ahora = turnoDeBatalla(p)
  return Object.entries(p.juego.ultimoDisparo ?? {}).flatMap(([id, t]) => (ahora - t <= 1 ? [id] : []))
}

function conMarca(u: UnidadEnMesa, marca?: MarcaEstado, quitar?: MarcaEstado): UnidadEnMesa {
  const marcas = u.marcas.filter(m => m !== marca && m !== quitar)
  return { ...u, marcas: marca ? [...marcas, marca] : marcas }
}

function recorridoCon(p: Partida, id: string, pos: Punto): number {
  const u = p.mesa.unidades.find(x => x.instanciaId === id)
  return (p.juego.recorrido?.[id] ?? 0) + (u ? distanciaEntrePuntos(u.pos, pos) : 0)
}

function cerrarAtaque(p: Partida): Partida {
  const ataque = p.juego.ataque
  if (!ataque) return p
  const disparo = ataque.modo === 'disparo'
  const evento =
    disparo && ataque.resumenes.length > 0
      ? { tipo: 'disparo' as const, atacanteId: ataque.atacanteId, blancos: ataque.blancos ?? [] }
      : null
  const sin: Partida = { ...p, juego: { ...p.juego, ataque: null, evento } }
  if (ataque.resumenes.length === 0) return sin
  const resumen = `${disparo ? 'Disparó' : 'Combatió'} · ${ataque.resumenes.join(' · ')}`
  return aplicar(sin, {
    tipo: 'marcarEnFase',
    instanciaId: ataque.atacanteId,
    estado: { accion: disparo ? 'disparo' : 'combatio', resumen },
    marca: disparo ? 'ha_disparado' : undefined,
  })
}

function gastar(p: Partida, e?: EstratagemaUsada): Partida {
  if (!e) return p
  const lado = e.lado ?? 'oponente'
  const pm = { ...p.juego.pm, [lado]: Math.max(0, p.juego.pm[lado] - e.pm) }
  return { ...p, juego: { ...p.juego, pm, estratagemas: [...(p.juego.estratagemas ?? []), e] } }
}

/** Aplica una acción a la partida, sin historial. */
export function aplicar(p: Partida, a: AccionPartida): Partida {
  switch (a.tipo) {
    case 'irAPaso':
      return { ...p, preparacion: { ...p.preparacion, paso: a.paso } }
    // Cambiar un ejército o la misión invalida el despliegue hecho: se rehace al
    // volver al paso Despliegue.
    case 'fijarEjercito':
      return { ...p, preparacion: { ...p.preparacion, ejercito: a.ejercito }, mesa: { ...p.mesa, unidades: [] } }
    case 'fijarEnemigo':
      return { ...p, preparacion: { ...p.preparacion, enemigo: a.enemigo }, mesa: { ...p.mesa, unidades: [] } }
    case 'fijarMision':
      return {
        ...p,
        preparacion: { ...p.preparacion, mision: a.mision },
        mesa: { ...p.mesa, ...a.mesa, unidades: [] },
      }
    case 'colocarUnidades':
      return { ...p, mesa: { ...p.mesa, unidades: a.unidades } }
    case 'moverUnidad': {
      const llega = a.estado?.accion === 'llego'
      const movida: Partida = {
        ...p,
        mesa: {
          ...p.mesa,
          unidades: p.mesa.unidades.map(u => (u.instanciaId === a.instanciaId ? conMarca({ ...u, pos: a.pos }, a.marca, llega ? 'en_reserva' : undefined) : u)),
        },
        juego: a.estado
          ? {
              ...p.juego,
              estadoFase: { ...p.juego.estadoFase, [a.instanciaId]: a.estado },
              recorrido: { ...p.juego.recorrido, [a.instanciaId]: llega ? RECORRIDO_AL_LLEGAR : recorridoCon(p, a.instanciaId, a.pos) },
            }
          : p.juego,
      }
      if (!a.estado || p.juego.fase !== 'combate') return movida
      return anotarCombate(p, { ...movida, juego: { ...movida.juego, estadoFase: p.juego.estadoFase } }, a.instanciaId, a.estado)
    }
    case 'actualizarUnidad':
      return {
        ...p,
        mesa: {
          ...p.mesa,
          unidades: p.mesa.unidades.map(u => (u.instanciaId === a.unidad.instanciaId ? a.unidad : u)),
        },
      }
    case 'reservar':
      return {
        ...p,
        mesa: {
          ...p.mesa,
          unidades: p.mesa.unidades.map(u =>
            u.instanciaId === a.instanciaId ? conMarca(u, a.si ? 'en_reserva' : undefined, a.si ? undefined : 'en_reserva') : u
          ),
        },
      }
    case 'marcarEnFase': {
      if (a.unidad) p = aplicar(p, { tipo: 'actualizarUnidad', unidad: a.unidad })
      const marcada: Partida = {
        ...p,
        mesa:
          a.marca || a.quitar
            ? {
                ...p.mesa,
                unidades: p.mesa.unidades.map(u =>
                  u.instanciaId === a.instanciaId ? conMarca(u, a.marca, a.quitar) : u
                ),
              }
            : p.mesa,
        juego: {
          ...p.juego,
          estadoFase: { ...p.juego.estadoFase, [a.instanciaId]: a.estado },
          ...(a.estado.accion === 'disparo' && {
            ultimoDisparo: { ...p.juego.ultimoDisparo, [a.instanciaId]: turnoDeBatalla(p) },
          }),
        },
      }
      if (p.juego.fase !== 'combate') return marcada
      return anotarCombate(p, { ...marcada, juego: { ...marcada.juego, estadoFase: p.juego.estadoFase } }, a.instanciaId, a.estado)
    }
    case 'iniciarAtaque':
      return {
        ...p,
        juego: {
          ...p.juego,
          ataque: { atacanteId: a.atacanteId, modo: a.modo, blancoId: null, usadas: [], resumenes: [] },
          evento: null,
        },
      }
    case 'elegirBlanco':
      return p.juego.ataque
        ? gastar({ ...p, juego: { ...p.juego, ataque: { ...p.juego.ataque, blancoId: a.blancoId } } }, a.estratagema)
        : p
    case 'resolverAtaque': {
      const ataque = p.juego.ataque
      if (!ataque) return p
      const clave = `${ataque.atacanteId}:${ataque.modo}`
      const siguiente: Partida = {
        ...p,
        mesa: {
          ...p.mesa,
          unidades: p.mesa.unidades.map(u =>
            u.instanciaId === a.blanco.instanciaId ? a.blanco : u.instanciaId === a.atacante.instanciaId ? a.atacante : u
          ),
        },
        juego: {
          ...p.juego,
          armasDe: { ...p.juego.armasDe, [clave]: a.usos },
          unicas: [...(p.juego.unicas ?? []), ...a.unicas],
          ataque: {
            ...ataque,
            blancoId: null, usadas: a.usos, resumenes: [...ataque.resumenes, a.resumen],
            blancos: [...(ataque.blancos ?? []), a.blanco.instanciaId],
          },
        },
      }
      return a.seguir ? siguiente : cerrarAtaque(siguiente)
    }
    case 'terminarAtaque':
      return cerrarAtaque(p)
    case 'comenzarJuego': {
      const turnoDe = primerTurno(p)
      return {
        ...p,
        etapa: 'jugando',
        juego: {
          ...p.juego,
          ronda: 1,
          fase: 'mando',
          turnoDe,
          pm: pmBasicos(p.juego.pm),
          estadoFase: {},
          enReservaAlInicio: p.mesa.unidades.filter(enReserva).map(u => u.instanciaId),
          reposicionadas: [],
        },
      }
    }
    case 'siguienteFase':
      return avanzarFase(p)
    case 'siguientePaso':
      // Si llega repetido, no se salta el paso que viene.
      if (a.sola && (pasoDe(p).paso === 'combatir' || quienActua(p) !== 'oponente')) return p
      return siguientePaso(p)
    case 'sumarPuntos':
      return {
        ...p,
        juego: {
          ...p.juego,
          pv: { ...p.juego.pv, [a.lado]: Math.max(0, p.juego.pv[a.lado] + (a.pv ?? 0)) },
          pm: { ...p.juego.pm, [a.lado]: Math.max(0, p.juego.pm[a.lado] + (a.pm ?? 0)) },
        },
      }
    case 'fijarPlanOponente':
      return { ...p, oponente: { plan: a.plan, paso: a.paso ?? 0 } }
    case 'resolverIA': {
      const conCambios: Partida = a.cambios
        ? {
            ...p,
            mesa: {
              ...p.mesa,
              unidades: p.mesa.unidades.map(u => a.cambios!.find(c => c.instanciaId === u.instanciaId) ?? u),
            },
          }
        : p
      const movida = a.pos
        ? aplicar(conCambios, { tipo: 'moverUnidad', instanciaId: a.instanciaId, pos: a.pos, estado: a.estado })
        : conCambios
      const { instanciaId, estado, marca, quitar } = a
      // En combate, moverse ya dejó anotada la acción.
      const anotada = a.pos && p.juego.fase === 'combate'
      const marcada = gastar(
        anotada ? movida : aplicar(movida, { tipo: 'marcarEnFase', instanciaId, estado, marca, quitar }),
        a.estratagema
      )
      const lista: Partida = {
        ...marcada,
        juego: { ...marcada.juego, evento: null, unicas: [...(marcada.juego.unicas ?? []), ...(a.unicas ?? [])] },
      }
      // Era su reacción al final de tu movimiento: la fase ya había terminado.
      return p.juego.evento?.tipo === 'finMovimiento' ? avanzarFase(lista) : lista
    }
    case 'reanimarIA': {
      const lista = gastar(aplicar(p, { tipo: 'actualizarUnidad', unidad: a.unidad }), a.estratagema)
      return {
        ...lista,
        juego: { ...lista.juego, reanimadas: [...(lista.juego.reanimadas ?? []), a.unidad.instanciaId] },
      }
    }
    case 'usarEstratagema': {
      const q = gastar(p, a.uso)
      if (!RETIRA_A_RESERVAS.test(a.uso.efecto)) return q
      return {
        ...aplicar(q, { tipo: 'reservar', instanciaId: a.uso.unidadId, si: true }),
        juego: { ...q.juego, reposicionadas: [...(q.juego.reposicionadas ?? []), a.uso.unidadId] },
      }
    }
    case 'elegirDoctrina':
      if (a.para) {
        const suyas = Object.fromEntries(a.para.map(id => [id, a.doctrina]))
        return { ...p, juego: { ...p.juego, doctrinaDe: { ...p.juego.doctrinaDe, ...suyas } } }
      }
      return {
        ...p,
        juego: { ...p.juego, doctrina: a.doctrina, doctrinasUsadas: [...(p.juego.doctrinasUsadas ?? []), a.doctrina] },
      }
    case 'finMovimiento':
      return { ...p, juego: { ...p.juego, evento: { tipo: 'finMovimiento' } } }
    case 'anotar':
      return { ...p, bitacora: [...p.bitacora, { ronda: p.juego.ronda, lado: a.lado, resumen: a.resumen }] }
    case 'terminar':
      return { ...p, etapa: 'terminada' }
  }
}

// ─── Con historial ───────────────────────────────────────────────────────────

export interface EstadoPartida {
  partida: Partida | null
  /** Copias anteriores, la más reciente al final. */
  historial: Partida[]
}

export type AccionEstado =
  | AccionPartida
  | { tipo: 'nueva'; partida?: Partida }
  | { tipo: 'cargar'; estado: EstadoPartida }
  | { tipo: 'deshacer' }
  | { tipo: 'abandonar' }

/** Acciones que no merecen un paso de deshacer. */
const SIN_HISTORIAL = new Set<AccionPartida['tipo']>(['irAPaso', 'fijarPlanOponente'])

export function reducir(estado: EstadoPartida, a: AccionEstado): EstadoPartida {
  switch (a.tipo) {
    case 'nueva':
      return { partida: a.partida ?? crearPartida(), historial: [] }
    case 'cargar':
      return a.estado
    case 'abandonar':
      return { partida: null, historial: [] }
    case 'deshacer': {
      if (estado.historial.length === 0) return estado
      const historial = estado.historial.slice(0, -1)
      // Con fecha de ahora: deshacer es un cambio más, y al sincronizar gana lo más nuevo.
      const previa = estado.historial[estado.historial.length - 1]
      return { partida: { ...previa, actualizada: new Date().toISOString() }, historial }
    }
    default: {
      const p = estado.partida
      if (!p) return estado
      const aplicada = aplicar(p, a)
      const siguiente = {
        ...aplicada,
        bitacora: [...aplicada.bitacora, ...entradasDe(p, aplicada, a)],
        actualizada: new Date().toISOString(),
      }
      // Si deshacer volviera justo antes de un paso que la IA da sola, lo daría de nuevo.
      if (SIN_HISTORIAL.has(a.tipo) || (a.tipo === 'siguientePaso' && a.sola)) return { ...estado, partida: siguiente }
      return { partida: siguiente, historial: [...estado.historial, p].slice(-LIMITE_HISTORIAL) }
    }
  }
}
