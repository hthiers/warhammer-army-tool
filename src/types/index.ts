// ─── Armas ───────────────────────────────────────────────────────────────────

export interface ArmaDistancia {
  nombre: string
  rango: string
  A: number | string
  HP: string
  F: number
  FP: number
  D: number | string
  especial?: string
  opcional?: boolean
  esAlternativa?: boolean
  /** En una unidad adjunta: de qué componente es y cuántas miniaturas suyas quedan. */
  portador?: number
  minis?: number
}

export interface ArmaCombate {
  nombre: string
  A: number | string
  HA: string
  F: number
  FP: number
  D: number | string
  especial?: string
  opcional?: boolean
  esAlternativa?: boolean
  /** En una unidad adjunta: de qué componente es y cuántas miniaturas suyas quedan. */
  portador?: number
  minis?: number
}

export type Arma = ArmaDistancia | ArmaCombate

// ─── Unidad ──────────────────────────────────────────────────────────────────

export interface Stats {
  MOV: string
  RES: number
  HER: number
  SALV: string
  INV: string
  LID: string
  OC: number
}

export interface Habilidad {
  nombre: string
  desc: string
}

export interface Adjunta {
  /** El séquito solo entra a una unidad que ya lleva a un Criptecnólogo, y cuenta como tropa. */
  rol: 'Líder' | 'Apoyo' | 'Séquito'
  unidades: string[]
}

export type RolIA = 'asalto' | 'disparo' | 'linea' | 'soporte' | 'mando'

/** Lo que una habilidad cambia en los ataques de su propia unidad, para que la app lo sume
 *  sola. Las habilidades que se deciden en la mesa no van acá: solo en `habilidades`. */
export interface Bono {
  nombre: string
  modo?: 'disparo' | 'combate'
  /** Solo las armas cuyo nombre calza. */
  arma?: RegExp
  si?: {
    /** Cargó este turno. */
    cargo?: boolean
    /** El blanco está a esta distancia o menos. */
    hasta?: number
    /** Monstruo o Vehículo (`grande`), o cualquier otra cosa (`chico`). */
    blanco?: 'grande' | 'chico'
    /** El blanco no tiene otra unidad de su bando a esta distancia. */
    aislado?: number
    /** Le quedan estas heridas o menos. */
    heridas?: number
    /** Está unida a otra unidad. */
    lidera?: boolean
  }
  A?: number
  F?: number
  /** Positivo: mejora el FP. */
  FP?: number
  D?: number
  impactar?: number
  herir?: number
  sostenidos?: number
  letales?: boolean
  /** Impacto crítico desde este número sin modificar. */
  critico?: number
  repite?: { impactar?: 'unos' | 'todo'; herir?: 'unos' | 'todo'; dano?: boolean }
}

/** Lo que las reglas le permiten a una unidad pese a haber avanzado o retrocedido. */
export interface Permisos {
  dispararTrasAvanzar: boolean
  dispararTrasRetroceder: boolean
  cargarTrasAvanzar: boolean
  cargarTrasRetroceder: boolean
}

export interface Unidad {
  id: string
  nombre: string
  pts: number
  /** Miniaturas que incluyen esos puntos, según el Manual de campo Munitorum. Sin
   *  indicar, es una sola. */
  miniaturas?: number
  color: string
  activo?: boolean
  rolIA?: RolIA
  palabrasClave: string[]
  stats: Stats
  distancia: ArmaDistancia[]
  combate: ArmaCombate[]
  habilidades: Habilidad[]
  bonos?: Bono[]
  permisos?: Partial<Permisos>
  /** Resta esto al Daño de cada ataque que se le asigna (mínimo 1). */
  restaDano?: number
  estratagemasRelacionadas: string[]
  adjunta?: Adjunta
}

// ─── Estratagema ──────────────────────────────────────────────────────────────

export interface Estratagema {
  id: string
  nombre: string
  tipo: string
  pm: number
  cuando: string
  blanco: string
  efecto: string
  restricciones?: string
  etiqueta?: string
}

// ─── Destacamento ─────────────────────────────────────────────────────────────

export interface Destacamento {
  id: string
  nombre: string
  dp: number
}

export interface ReglaDestacamento {
  nombre: string
  efectos: string[]
}

export interface Mejora {
  id: string
  nombre: string
  restriccion: string
  desc: string
}

// ─── Facción ──────────────────────────────────────────────────────────────────

export interface ReglaFaccion {
  id: string
  nombre: string
  desc: string
  efectos?: string[]
}

export interface DatosFaccion {
  id: string
  nombre: string
  color: string
  unidades: Unidad[]
  destacamentos: Destacamento[]
  reglas: Record<string, ReglaDestacamento>
  mejoras: Record<string, Mejora[]>
  estratagemas: Record<string, Estratagema[]>
  reglasFaccion: ReglaFaccion[]
}

// ─── Estado de la app ────────────────────────────────────────────────────────

export type Pestana = 'ficha' | 'destacamento' | 'faccion'
