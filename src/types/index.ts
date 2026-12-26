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
}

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
  rol: 'Líder' | 'Apoyo'
  unidades: string[]
}

export type RolIA = 'asalto' | 'disparo' | 'linea' | 'soporte' | 'mando'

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
