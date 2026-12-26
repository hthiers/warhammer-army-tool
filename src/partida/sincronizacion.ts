import type { ListaEjercito, Partida } from './tipos'
import { VERSION } from './persistencia'

// ─── Sincronización con la base de datos ─────────────────────────────────────
//
// El dispositivo siempre trabaja con su copia local y el servidor (servidor/api.ts)
// guarda la definitiva. Sin conexión no se detiene nada: lo pendiente se sube al
// volver. Entre dos versiones de lo mismo gana la de `actualizada` más reciente.

export interface Borrada {
  id: string
  actualizada: string
}

interface Documento {
  id: string
  actualizada: string
}

export interface Respuesta<T> {
  documentos: T[]
  borradas: Borrada[]
}

/** Lo que el servidor manda de cada partida al listarlas. */
export type ResumenPartida = Pick<Partida, 'id' | 'creada' | 'actualizada' | 'etapa' | 'preparacion' | 'juego'>

export function resumenDe(p: Partida): ResumenPartida {
  const { id, creada, actualizada, etapa, preparacion, juego } = p
  return { id, creada, actualizada, etapa, preparacion, juego }
}

const ESPERA_MAX_MS = 6000

async function pedir<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(), ESPERA_MAX_MS)
  try {
    const r = await fetch(ruta, { ...opciones, signal: control.signal })
    // Un hosting estático responde el index.html a cualquier ruta: eso no es la API.
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw new Error(`HTTP ${r.status}`)
    return (await r.json()) as T
  } finally {
    clearTimeout(reloj)
  }
}

function sincronizar<T>(tabla: 'listas' | 'partidas', documentos: Documento[], borradas: Borrada[]) {
  return pedir<Respuesta<T>>(`/api/${tabla}/sincronizar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: VERSION, documentos, borradas }),
  })
}

export const sincronizarListas = (listas: ListaEjercito[], borradas: Borrada[]) =>
  sincronizar<ListaEjercito>('listas', listas, borradas)

export const sincronizarPartidas = (partidas: Partida[], borradas: Borrada[]) =>
  sincronizar<ResumenPartida>('partidas', partidas, borradas)

export const traerPartida = (id: string) =>
  pedir<Partida>(`/api/partidas/${encodeURIComponent(id)}?version=${VERSION}`)

/**
 * Junta lo local con lo que respondió el servidor. Se compara contra lo local de
 * AHORA, no lo enviado: si algo cambió mientras viajaba la respuesta, no se pierde.
 */
export function fusionar<T extends Documento>(locales: T[], r: Respuesta<T>, borradasLocales: Borrada[]): T[] {
  const porId = new Map<string, T>()
  for (const d of [...r.documentos, ...locales]) {
    const otro = porId.get(d.id)
    if (!otro || d.actualizada > otro.actualizada) porId.set(d.id, d)
  }
  for (const b of [...r.borradas, ...borradasLocales]) {
    const d = porId.get(b.id)
    if (d && b.actualizada >= d.actualizada) porId.delete(b.id)
  }
  return [...porId.values()].sort((a, b) => (a.actualizada < b.actualizada ? 1 : -1))
}

/** Llama a `f` cuando vale la pena reintentar: vuelve la red, vuelves a la app, o cada
 *  30 s mientras está visible. Devuelve cómo dejar de hacerlo. */
export function alReintentar(f: () => void): () => void {
  const siVisible = () => {
    if (document.visibilityState === 'visible') f()
  }
  window.addEventListener('online', siVisible)
  document.addEventListener('visibilitychange', siVisible)
  const reloj = setInterval(siVisible, 30_000)
  return () => {
    window.removeEventListener('online', siVisible)
    document.removeEventListener('visibilitychange', siVisible)
    clearInterval(reloj)
  }
}
