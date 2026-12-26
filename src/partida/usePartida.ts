import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { ListaEjercito, Partida } from './tipos'
import type { AccionEstado } from './reducer'
import { reducir } from './reducer'
import {
  cargarListas,
  cargarListasBorradas,
  cargarPartida,
  cargarPendientes,
  guardarListas,
  guardarListasBorradas,
  guardarPartida,
  guardarPendientes,
} from './persistencia'
import type { Borrada, ResumenPartida } from './sincronizacion'
import {
  alReintentar,
  fusionar,
  resumenDe,
  sincronizarListas,
  sincronizarPartidas,
  traerPartida,
} from './sincronizacion'

/** Partida en curso, guardada en cada cambio. */
export function usePartida() {
  const [estado, despachar] = useReducer(reducir, undefined, cargarPartida)

  useEffect(() => {
    guardarPartida(estado)
  }, [estado])

  return {
    partida: estado.partida,
    puedeDeshacer: estado.historial.length > 0,
    /** Estado al que volvería deshacer, para que cada pantalla decida si lo ofrece. */
    anterior: estado.historial[estado.historial.length - 1] ?? null,
    despachar: despachar as (a: AccionEstado) => void,
  }
}

export type Conexion = 'conectando' | 'conectado' | 'sin-conexion'

/** Pausa tras el último cambio antes de subirlo: arrastrar varias fichas seguidas no
 *  genera una llamada por cada una. */
const PAUSA_MS = 1200

/**
 * Sube la partida en curso a la base y mantiene la lista de todas las guardadas.
 *
 * `jugando` evita que una versión del servidor reemplace la partida mientras la
 * tienes abierta: eso solo pasa estando en Inicio.
 */
export function useBasePartidas(
  partida: Partida | null,
  jugando: boolean,
  despachar: (a: AccionEstado) => void
) {
  const [guardadas, setGuardadas] = useState<ResumenPartida[]>([])
  const [conexion, setConexion] = useState<Conexion>('conectando')
  const pendientes = useRef<{ partidas: Partida[]; borradas: Borrada[] } | null>(null)
  pendientes.current ??= cargarPendientes()

  const actual = useRef({ partida, jugando })
  actual.current = { partida, jugando }
  const enCurso = useRef(false)
  const otraVez = useRef(false)

  const subir = useCallback(async () => {
    // De a una: si llega otro cambio mientras tanto, se sube al terminar.
    if (enCurso.current) {
      otraVez.current = true
      return
    }
    enCurso.current = true
    const cola = pendientes.current!
    const enviadas = [...cola.partidas]
    const borradas = [...cola.borradas]
    try {
      const r = await sincronizarPartidas(enviadas, borradas)
      // Solo sale de la cola lo que no cambió mientras viajaba.
      cola.partidas = cola.partidas.filter(p => !enviadas.some(e => e.id === p.id && e.actualizada === p.actualizada))
      cola.borradas = cola.borradas.filter(b => !borradas.includes(b))
      guardarPendientes(cola)
      setGuardadas(fusionar(cola.partidas.map(resumenDe), r, cola.borradas))
      setConexion('conectado')

      const { partida: p, jugando: j } = actual.current
      if (p && !j) {
        const enServidor = r.documentos.find(d => d.id === p.id)
        if (r.borradas.some(b => b.id === p.id && b.actualizada >= p.actualizada)) {
          despachar({ tipo: 'abandonar' })
        } else if (enServidor && enServidor.actualizada > p.actualizada) {
          // La seguiste en otro dispositivo: se toma esa versión.
          const nueva = await traerPartida(p.id)
          const ahora = actual.current
          if (!ahora.jugando && ahora.partida?.id === p.id && nueva.actualizada > ahora.partida.actualizada) {
            despachar({ tipo: 'cargar', estado: { partida: nueva, historial: [] } })
          }
        }
      }
    } catch {
      setConexion('sin-conexion')
    } finally {
      enCurso.current = false
      if (otraVez.current) {
        otraVez.current = false
        void subir()
      }
    }
  }, [despachar])

  // Cada cambio entra a la cola al tiro (sobrevive a cerrar la app) y se sube tras la
  // pausa. Una partida sin ejército aún no vale la pena guardarla.
  useEffect(() => {
    if (!partida?.preparacion.ejercito) return
    const cola = pendientes.current!
    cola.partidas = [partida, ...cola.partidas.filter(p => p.id !== partida.id)]
    guardarPendientes(cola)
    setGuardadas(prev => fusionar(prev, { documentos: [resumenDe(partida)], borradas: [] }, []))
    const t = setTimeout(() => void subir(), PAUSA_MS)
    return () => clearTimeout(t)
  }, [partida, subir])

  // Al abrir la app y cada vez que vuelves a Inicio, para ver lo de otros dispositivos.
  useEffect(() => {
    if (jugando) return
    const cola = pendientes.current!
    setGuardadas(prev => fusionar(prev, { documentos: cola.partidas.map(resumenDe), borradas: [] }, cola.borradas))
    void subir()
  }, [jugando, subir])

  useEffect(() => alReintentar(() => void subir()), [subir])

  /** Deja `id` como partida en curso. Devuelve si se pudo. */
  const abrir = useCallback(
    async (id: string): Promise<boolean> => {
      let p = pendientes.current!.partidas.find(x => x.id === id)
      if (!p) {
        try {
          p = await traerPartida(id)
        } catch {
          setConexion('sin-conexion')
          return false
        }
      }
      despachar({ tipo: 'cargar', estado: { partida: p, historial: [] } })
      return true
    },
    [despachar]
  )

  const borrar = useCallback(
    (id: string) => {
      const cola = pendientes.current!
      const marca = { id, actualizada: new Date().toISOString() }
      cola.partidas = cola.partidas.filter(p => p.id !== id)
      cola.borradas = [...cola.borradas, marca]
      guardarPendientes(cola)
      setGuardadas(prev => prev.filter(p => p.id !== id))
      if (actual.current.partida?.id === id) despachar({ tipo: 'abandonar' })
      void subir()
    },
    [despachar, subir]
  )

  return { guardadas, conexion, abrir, borrar }
}

/** Listas de ejército guardadas, la más reciente primero. */
export function useListas() {
  const [listas, setListas] = useState<ListaEjercito[]>(cargarListas)
  const [borradas, setBorradas] = useState<Borrada[]>(cargarListasBorradas)
  const actual = useRef({ listas, borradas })
  actual.current = { listas, borradas }

  useEffect(() => {
    guardarListas(listas)
    guardarListasBorradas(borradas)
  }, [listas, borradas])

  // Son pocas y livianas: se mandan todas y se recibe cómo quedaron.
  const subir = useCallback(async () => {
    const enviadas = actual.current
    try {
      const r = await sincronizarListas(enviadas.listas, enviadas.borradas)
      setListas(prev => {
        const nuevas = fusionar(prev, r, actual.current.borradas)
        const igual = nuevas.length === prev.length && nuevas.every((l, i) => l.id === prev[i].id && l.actualizada === prev[i].actualizada)
        return igual ? prev : nuevas
      })
      setBorradas(prev => {
        const quedan = prev.filter(b => !enviadas.borradas.includes(b))
        return quedan.length === prev.length ? prev : quedan
      })
    } catch {
      // Sin conexión: quedan guardadas aquí y se reintenta.
    }
  }, [])

  useEffect(() => {
    void subir()
  }, [listas, borradas, subir])

  useEffect(() => alReintentar(() => void subir()), [subir])

  const guardar = useCallback((lista: ListaEjercito) => {
    setListas(prev => [lista, ...prev.filter(l => l.id !== lista.id)])
  }, [])

  const borrar = useCallback((id: string) => {
    setListas(prev => prev.filter(l => l.id !== id))
    setBorradas(prev => [...prev, { id, actualizada: new Date().toISOString() }])
  }, [])

  return { listas, guardar, borrar }
}

export type Listas = ReturnType<typeof useListas>
