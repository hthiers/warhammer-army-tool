// ─── Dispositivos de referencia ───────────────────────────────────────────────
//
// Etapa 0 (design/plan-rediseno-ui.md). Mientras no haya tablet, los tamaños se
// razonan contra estas densidades: px CSS por pulgada física de pantalla.

export interface Dispositivo {
  id: string
  nombre: string
  /** Lado corto y lado largo, en px CSS. */
  corto: number
  largo: number
  /** px CSS por pulgada física. */
  pxPorPulgada: number
}

export const DISPOSITIVOS: Dispositivo[] = [
  // 1920 × 1200 a 10,1" con devicePixelRatio 1,5 → 1280 × 800 CSS, ~224 ppi físicos.
  { id: 'android10', nombre: 'Tablet Android 10" · 800 × 1280', corto: 800, largo: 1280, pxPorPulgada: 149.5 },
  // iPad 10,9": 2360 × 1640 a 264 ppi con devicePixelRatio 2 → 132 px CSS por pulgada.
  { id: 'ipad11', nombre: 'iPad 10,9" · 820 × 1180', corto: 820, largo: 1180, pxPorPulgada: 132 },
  // Fire HD 8 (7ª gen, 2017): 1280 × 800 a 189 ppi, devicePixelRatio 1,33 (medido)
  // → 601 × 962 CSS y ~142 px CSS por pulgada. En Silk, con las barras del navegador
  // y de Android visibles, la ventana queda en 602 × 777; en Firefox 143, en 600 × 832.
  { id: 'firehd8', nombre: 'Fire HD 8 (2017) · 601 × 962', corto: 601, largo: 962, pxPorPulgada: 142 },
]

const CLAVE = 'proto-dispositivo'

/** Dispositivo cuya pantalla coincide con la actual, si hay uno. Cada navegador
 *  tiene su propio localStorage, así que al abrir en uno nuevo se adivina. */
function detectarDispositivo(): Dispositivo | undefined {
  const corto = Math.min(screen.width, screen.height)
  const largo = Math.max(screen.width, screen.height)
  return DISPOSITIVOS.find(d => Math.abs(d.corto - corto) <= 8 && Math.abs(d.largo - largo) <= 8)
}

export function cargarDispositivo(): Dispositivo {
  const id = localStorage.getItem(CLAVE)
  return DISPOSITIVOS.find(d => d.id === id) ?? detectarDispositivo() ?? DISPOSITIVOS[0]
}

/** Pantalla táctil: en ella se prueba a pantalla completa, no dentro de un marco. */
export const ES_TACTIL = window.matchMedia?.('(pointer: coarse)').matches ?? false

export function guardarDispositivo(id: string) {
  localStorage.setItem(CLAVE, id)
}

export function pxPorMm(d: Dispositivo): number {
  return d.pxPorPulgada / 25.4
}

/** Diámetro mínimo de una zona tocable, en mm. */
export const TOQUE_MIN_MM = 9
