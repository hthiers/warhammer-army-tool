import { useCallback, useEffect, useReducer, useState } from 'react'
import type { ListaEjercito } from './tipos'
import type { AccionEstado } from './reducer'
import { reducir } from './reducer'
import { cargarListas, cargarPartida, guardarListas, guardarPartida } from './persistencia'

/** Partida en curso, guardada en cada cambio. */
export function usePartida() {
  const [estado, despachar] = useReducer(reducir, undefined, cargarPartida)

  useEffect(() => {
    guardarPartida(estado)
  }, [estado])

  return {
    partida: estado.partida,
    puedeDeshacer: estado.historial.length > 0,
    despachar: despachar as (a: AccionEstado) => void,
  }
}

/** Listas de ejército guardadas, la más reciente primero. */
export function useListas() {
  const [listas, setListas] = useState<ListaEjercito[]>(cargarListas)

  useEffect(() => {
    guardarListas(listas)
  }, [listas])

  const guardar = useCallback((lista: ListaEjercito) => {
    setListas(prev => [lista, ...prev.filter(l => l.id !== lista.id)])
  }, [])

  const borrar = useCallback((id: string) => {
    setListas(prev => prev.filter(l => l.id !== id))
  }, [])

  return { listas, guardar, borrar }
}
