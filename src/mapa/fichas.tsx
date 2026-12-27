import type { UnidadEnMesa } from '../types/tablero'
import { componentesDe } from '../engine/adjuntas'
import { resolverUnidad } from '../engine/informe'

// ─── Identificación de fichas ─────────────────────────────────────────────────
//
// Compartido por el mapa y la leyenda: iniciales, nombre corto, tipo de unidad
// (deducido de las palabras clave de la ficha de datos) y su ícono. Los íconos
// son trazos propios: los glifos Unicode fallan en la Fire y no se usa
// iconografía oficial.

export type TipoFicha =
  | 'infanteria'
  | 'lineaBatalla'
  | 'vehiculo'
  | 'bipode'
  | 'artilleria'
  | 'montada'
  | 'enjambre'
  | 'monstruo'
  | 'otro'

export const NOMBRE_TIPO: Record<TipoFicha, string> = {
  infanteria: 'Infantería',
  lineaBatalla: 'Línea de Batalla',
  vehiculo: 'Vehículo',
  bipode: 'Bípode',
  artilleria: 'Artillería',
  montada: 'Montada',
  enjambre: 'Enjambre',
  monstruo: 'Monstruo',
  otro: 'Unidad',
}

export interface EtiquetaFicha {
  ini: string
  nombre: string
  completo: string
  tipo: TipoFicha
  personaje: boolean
}

/** El tipo más específico gana: un bípode es vehículo, pero se dibuja distinto. */
export function tipoDeFicha(palabras: string[]): TipoFicha {
  const p = new Set(palabras.map(x => x.toLowerCase()))
  if (p.has('artillería')) return 'artilleria'
  if (p.has('vehículo')) return p.has('bípode') ? 'bipode' : 'vehiculo'
  if (p.has('monstruo')) return 'monstruo'
  if (p.has('enjambre')) return 'enjambre'
  if (p.has('montada')) return 'montada'
  if (p.has('línea de batalla')) return 'lineaBatalla'
  if (p.has('infantería')) return 'infanteria'
  return 'otro'
}

// ── Iniciales y nombres ───────────────────────────────────────────────────────

const PALABRAS_MENORES = new Set(['de', 'la', 'del', 'con', 'el', 'los', 'las', 'y'])
/** Palabras que no distinguen una unidad de otra: «Escuadra de Exterminadores» y
 *  «Escuadra de Erradicadores» daban las mismas iniciales, EE. */
const PALABRAS_GENERICAS = new Set(['escuadra', 'unidad', 'escuadrón'])

function palabrasClave(nombre: string): string[] {
  const todas = nombre.split(/\s+/).filter(p => !PALABRAS_MENORES.has(p.toLowerCase()))
  const distintivas = todas.filter(p => !PALABRAS_GENERICAS.has(p.toLowerCase()))
  return distintivas.length > 0 ? distintivas : todas
}

/** «Teniente Primaris» → TP; una sola palabra, «Batidores» → Ba. Con `largo`, la
 *  primera palabra aporta dos letras, para desempatar: Exterminadores → Ex. */
function iniciales(nombre: string, largo = false): string {
  const p = palabrasClave(nombre).slice(0, 3)
  if (p.length === 1 || largo) {
    return p[0].slice(0, 2).replace(/^./, c => c.toUpperCase()) + p.slice(1).map(x => x[0].toUpperCase()).join('')
  }
  return p.map(x => x[0].toUpperCase()).join('')
}

/** Nombre para mostrar bajo la ficha, sin las palabras genéricas. */
function nombreCorto(nombre: string): string {
  const corto = palabrasClave(nombre).slice(0, 2).join(' ')
  return corto.length > 16 ? `${corto.slice(0, 15)}…` : corto
}

export function calcularEtiquetas(unidades: UnidadEnMesa[]): Map<string, EtiquetaFicha> {
  const cuenta = new Map<string, number>()
  const repetidas = new Map<string, number>()
  for (const u of unidades) cuenta.set(u.unidadId, (cuenta.get(u.unidadId) ?? 0) + 1)
  // Si dos tipos de unidad distintos comparten iniciales, ambos usan la versión larga.
  const tiposPorIniciales = new Map<string, Set<string>>()
  for (const u of unidades) {
    const ini = iniciales((componentesDe(u).find(c => c.miniaturas > 0)?.perfil ?? resolverUnidad(u))?.nombre ?? u.unidadId)
    if (!tiposPorIniciales.has(ini)) tiposPorIniciales.set(ini, new Set())
    tiposPorIniciales.get(ini)!.add(u.unidadId)
  }
  const res = new Map<string, EtiquetaFicha>()
  for (const u of unidades) {
    // La ficha muestra a la tropa; la estrella avisa que lleva un personaje.
    const datos = componentesDe(u).find(c => c.miniaturas > 0)?.perfil ?? resolverUnidad(u)
    const corto = datos?.nombre ?? u.unidadId
    const completo = resolverUnidad(u)?.nombre ?? corto
    const palabras = datos?.palabrasClave ?? []
    let ini = iniciales(corto)
    if ((tiposPorIniciales.get(ini)?.size ?? 0) > 1) ini = iniciales(corto, true)
    let nombre = nombreCorto(corto)
    if ((cuenta.get(u.unidadId) ?? 0) > 1) {
      const n = (repetidas.get(u.unidadId) ?? 0) + 1
      repetidas.set(u.unidadId, n)
      ini += n
      nombre += ` ${n}`
    }
    res.set(u.instanciaId, {
      ini,
      nombre,
      completo,
      tipo: tipoDeFicha(palabras),
      personaje: (resolverUnidad(u)?.palabrasClave ?? palabras).some(p => p.toLowerCase() === 'personaje'),
    })
  }
  return res
}

// ── Íconos ────────────────────────────────────────────────────────────────────

/** Círculo como trazo de path, para mezclarlo con líneas en un solo `d`. */
const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

/** Trazos en una caja de 24 × 24; `relleno` va pintado en lugar de trazado. */
const TRAZOS: Record<TipoFicha, { trazo?: string; relleno?: string }> = {
  // Chevron: tropa a pie.
  infanteria: { trazo: 'M5 16l7-7 7 7' },
  // Doble chevron: la tropa base del ejército.
  lineaBatalla: { trazo: 'M5 12l7-6 7 6M5 19l7-6 7 6' },
  // Casco con orugas.
  vehiculo: { trazo: `M3 9h18v6H3zM8 9V5h8v4${c(7, 18.5, 2)}${c(17, 18.5, 2)}` },
  // Cuerpo con dos patas.
  bipode: { trazo: 'M7 3h10v8H7zM9.5 11 7 21M14.5 11 17 21M5 21h4M15 21h4' },
  // Cañón inclinado sobre una rueda.
  artilleria: { trazo: `M6 15 20 6${c(8, 17, 3.5)}` },
  // Rueda con líneas de velocidad.
  montada: { trazo: `${c(15, 13, 5.5)}M2 9h6M3 13h5M2 17h6` },
  // Tres puntos agrupados.
  enjambre: { relleno: `${c(7.5, 9, 3)}${c(16.5, 9, 3)}${c(12, 17, 3)}` },
  // Tres zarpazos.
  monstruo: { trazo: 'M6 4l3 16M12 3v17M18 4l-3 16' },
  otro: { relleno: c(12, 12, 4) },
}

export const TRAZO_ESTRELLA =
  'M12 2.5l2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z'

/**
 * Ícono del tipo de unidad. Dentro del mapa se posiciona con `x`/`y` (esquina) y
 * `tam`; fuera, en HTML, solo con `tam`.
 */
export function IconoTipo(props: { tipo: TipoFicha; tam: number; x?: number; y?: number; color?: string }) {
  const { tipo, tam, x, y, color = 'currentColor' } = props
  const t = TRAZOS[tipo]
  return (
    <svg x={x} y={y} width={tam} height={tam} viewBox="0 0 24 24" aria-hidden style={{ overflow: 'visible' }}>
      {t.trazo && (
        <path d={t.trazo} fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {t.relleno && <path d={t.relleno} fill={color} />}
    </svg>
  )
}
