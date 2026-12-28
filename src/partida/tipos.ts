import type { PosturaId } from '../types/misiones'
import type { DoctrinaId } from '../data/spacemarines/reglasFaccion'
import type { DisenoId } from '../data/misiones/layouts'
import type {
  EntradaBitacora,
  Fase,
  Lado,
  MedidasMesa,
  ObjetivoMesa,
  PiezaTerreno,
  Rol,
  UnidadEnMesa,
  ZonaDespliegue,
} from '../types/tablero'

// ─── Modelo único de la partida ──────────────────────────────────────────────
//
// Un solo objeto con todo lo que hace falta para preparar, jugar y retomar una
// partida contra la IA. Lo consumen Inicio, Preparar y Jugar; la interfaz
// clásica (?clasico) sigue con sus propios estados hasta que se borre.
//
// La mesa usa los mismos tipos que el motor (`UnidadEnMesa`, `PiezaTerreno`…), así
// `estadoTableroDe()` entrega un `EstadoTablero` sin copiar ni traducir nada.

/** Unidad elegida en una lista, antes de estar en la mesa. */
export interface UnidadDeLista {
  /** Id de la entrada en la lista: permite dos escuadras de la misma unidad. */
  id: string
  unidadId: string
  miniaturas: number
  /** Líder o apoyo: id de la entrada a la que va unido. null: va solo a propósito. */
  lideraA?: string | null
}

/** Lista de ejército guardada aparte de la partida, para reusarla. */
export interface ListaEjercito {
  id: string
  nombre: string
  faccionId: string
  /** Uno o más, dentro del presupuesto de DP que dan los puntos de la lista. */
  destacamentos: string[]
  unidades: UnidadDeLista[]
  /** ISO 8601. Ordena las listas por uso reciente. */
  actualizada: string
}

/** Un ejército ya fijado para esta partida: copia de la lista, no referencia, para
 *  que editar la lista después no cambie una partida en curso. */
export interface EjercitoPartida {
  faccionId: string
  destacamentos: string[]
  unidades: UnidadDeLista[]
  /** Lista de origen, si salió de una guardada. */
  listaId?: string
}

export interface MisionPartida {
  posturaPropia: PosturaId
  posturaOponente: PosturaId
  diseno: DisenoId
  rolPropio: Rol
  /** Quién juega el primer turno de cada ronda: lo indica la misión. */
  primero: Lado
}

export type PasoPreparar = 'ejercito' | 'enemigo' | 'mision' | 'despliegue'

export const PASOS_PREPARAR: PasoPreparar[] = ['ejercito', 'enemigo', 'mision', 'despliegue']

export type EtapaPartida = 'preparando' | 'jugando' | 'terminada'

/** Lo que una unidad propia ya hizo en la fase en curso (patrón de P2). */
export interface EstadoUnidadFase {
  /** `avanza` y `carga`: ya tiró el dado y falta mover. Las demás están terminadas. */
  accion:
    | 'movio'
    | 'avanza'
    | 'avanzo'
    | 'retrocedio'
    | 'quieta'
    | 'disparo'
    | 'carga'
    | 'cargo'
    | 'combatio'
    | 'agrupo'
    | 'consolido'
    /** Hizo las tiradas de riesgo de la Huida desesperada y le falta mover. */
    | 'huye'
    /** Llegó desde las reservas. */
    | 'llego'
    /** Eligió no actuar, o resolvió algo que no deja otra huella. */
    | 'paso'
  /** Resultado del dado de avanzar (1D6) o de carga (2D6), si lo hubo. */
  d6?: number
  /** Lo que hizo, para mostrarlo: «Movió 4,5"». */
  resumen?: string
}

/** Ataque abierto: hasta cerrarlo no se puede actuar con otra unidad ni pasar de fase. */
export interface AtaqueEnCurso {
  atacanteId: string
  modo: 'disparo' | 'combate'
  /** null mientras se espera que el jugador elija el blanco en el mapa. */
  blancoId: string | null
  /** Miniaturas que ya atacaron con cada arma, si reparte entre varios blancos. */
  usadas: number[]
  /** Un resumen por blanco ya resuelto. */
  resumenes: string[]
  /** Unidades atacadas, para las reacciones de la IA. */
  blancos?: string[]
}

/** En qué va la fase de combate (sección 12). La maneja `combate.ts`. */
export interface PasoCombate {
  paso: 'agruparse' | 'combatir' | 'consolidar' | 'fin'
  /** Quién mueve, al agruparse y al consolidar. */
  lado: Lado
  /** Aptas para combatir en la fase, aunque después dejen de estar trabadas. */
  aptas: string[]
  /** Ya elegidas para combatir en la fase. */
  combatieron: string[]
  /** Se agrupó para combatir a la carrera y le falta atacar. */
  aLaCarrera?: string
  /** Trabadas por una consolidación, sin haber combatido: responden enseguida. */
  replica: string[]
}

export interface EstratagemaUsada {
  id: string
  nombre: string
  pm: number
  efecto: string
  unidadId: string
  /** Ronda, turno y fase en que se usó. */
  momento: string
  /** Quién la usó; sin indicar, la IA. */
  lado?: Lado
}

/** Algo que acaba de pasar en tu turno y a lo que la IA puede reaccionar. */
export type EventoJuego = { tipo: 'disparo'; atacanteId: string; blancos: string[] } | { tipo: 'finMovimiento' }

export interface Partida {
  id: string
  /** ISO 8601. */
  creada: string
  actualizada: string
  etapa: EtapaPartida

  preparacion: {
    paso: PasoPreparar
    ejercito: EjercitoPartida | null
    enemigo: EjercitoPartida | null
    mision: MisionPartida | null
  }

  mesa: {
    medidas: MedidasMesa
    unidades: UnidadEnMesa[]
    objetivos: ObjetivoMesa[]
    zonas: ZonaDespliegue[]
    piezas: PiezaTerreno[]
  }

  juego: {
    ronda: number
    fase: Fase
    turnoDe: Lado
    pm: Record<Lado, number>
    pv: Record<Lado, number>
    secundariasActivas: Record<Lado, string[]>
    /** Por instanciaId; se vacía al cambiar de fase. */
    estadoFase: Record<string, EstadoUnidadFase>

    // Opcionales: las partidas guardadas antes no los traen.
    ataque?: AtaqueEnCurso | null
    /** Miniaturas por arma en su último ataque, por `instanciaId:modo`. */
    armasDe?: Record<string, number[]>
    /** Armas de Disparo Único gastadas, como `instanciaId:índice`. */
    unicas?: string[]
    /** Pulgadas que movió cada unidad en el turno. */
    recorrido?: Record<string, number>
    /** Las usadas en la batalla, por ambos bandos. */
    estratagemas?: EstratagemaUsada[]
    /** Unidades que ya reanimaron en esta fase. */
    reanimadas?: string[]
    /** Turno de la batalla en que cada unidad disparó por última vez, para saber si está oculta. */
    ultimoDisparo?: Record<string, number>
    evento?: EventoJuego | null
    combate?: PasoCombate | null
    /** Las que partieron la batalla en reservas. */
    enReservaAlInicio?: string[]
    /** Las que volvieron a las reservas durante la batalla: no se pierden al final de la ronda 3. */
    reposicionadas?: string[]
    /** Doctrina de Combate activa, y las ya elegidas en la batalla. */
    doctrina?: DoctrinaId | null
    doctrinasUsadas?: DoctrinaId[]
    /** Doctrina propia de una unidad (Visión estratégica), por instanciaId. */
    doctrinaDe?: Record<string, DoctrinaId>
  }

  /** Turno enemigo en curso: el plan y en qué acción va, para retomarlo si la app se
   *  cierra a mitad. El plan es opaco aquí; lo interpreta quien lo produjo. */
  oponente: {
    plan: unknown | null
    paso: number
  }

  bitacora: EntradaBitacora[]
}
