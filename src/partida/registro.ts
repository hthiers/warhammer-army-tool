import type { EntradaBitacora, Lado } from '../types/tablero'
import { DOCTRINAS_COMBATE } from '../data/spacemarines/reglasFaccion'
import { resolverUnidad } from '../engine/informe'
import { estaHecha, estaViva } from './fases'
import type { AccionPartida } from './reducer'
import type { Partida } from './tipos'

// ─── Registro de la partida ──────────────────────────────────────────────────
//
// Se escribe solo a partir de cada acción, de los dos bandos. Sirve para repasar qué pasó
// y como memoria para quien planifique el turno de la IA.

/** Lo que hay que anotar después de aplicar `a`. */
export function entradasDe(antes: Partida, despues: Partida, a: AccionPartida): EntradaBitacora[] {
  if (antes.etapa !== 'jugando') return []
  const { ronda, fase, turnoDe } = antes.juego
  const anotar = (lado: Lado, resumen: string): EntradaBitacora => ({ ronda, fase, turnoDe, lado, resumen })
  const unidad = (id: string) => antes.mesa.unidades.find(u => u.instanciaId === id)
  const de = (id: string, texto?: string): EntradaBitacora[] => {
    const u = unidad(id)
    return u && texto ? [anotar(u.bando, `${resolverUnidad(u)?.nombre ?? u.unidadId}: ${texto}`)] : []
  }

  // Estratagemas: el gasto va dentro de otras acciones.
  const previas = antes.juego.estratagemas?.length ?? 0
  const usadas = (despues.juego.estratagemas ?? []).slice(previas).flatMap(e => {
    const u = unidad(e.unidadId)
    return [anotar(e.lado ?? 'oponente', `Usó ${e.nombre} (${e.pm} PM)${u ? ` en ${resolverUnidad(u)?.nombre}` : ''}`)]
  })

  switch (a.tipo) {
    case 'marcarEnFase':
    case 'resolverIA':
      return [...usadas, ...(estaHecha(a.estado) ? de(a.instanciaId, a.estado.resumen) : [])]
    case 'moverUnidad':
      return a.estado && estaHecha(a.estado) ? de(a.instanciaId, a.estado.resumen) : []
    case 'resolverAtaque':
    case 'terminarAtaque': {
      const ataque = antes.juego.ataque
      if (!ataque || despues.juego.ataque) return []
      const partes = [...ataque.resumenes, ...(a.tipo === 'resolverAtaque' ? [a.resumen] : [])]
      return partes.length > 0 ? de(ataque.atacanteId, `${ataque.modo === 'disparo' ? 'Disparó' : 'Combatió'} · ${partes.join(' · ')}`) : []
    }
    case 'reanimarIA': {
      const u = unidad(a.unidad.instanciaId)
      const vuelven = u ? a.unidad.miniaturas - u.miniaturas : 0
      return [...usadas, ...de(a.unidad.instanciaId, vuelven > 0 ? `reanimó ${vuelven} ${vuelven === 1 ? 'miniatura' : 'miniaturas'}` : 'reanimó heridas')]
    }
    case 'elegirDoctrina':
      return [
        anotar(
          'propio',
          `Eligió ${DOCTRINAS_COMBATE.find(d => d.id === a.doctrina)?.nombre}` +
            (a.para ? ` para ${a.para.flatMap(id => resolverUnidad(unidad(id)!)?.nombre ?? []).join(' y ')}` : '')
        ),
      ]
    case 'siguienteFase':
      return despues.mesa.unidades.flatMap((u, i) =>
        !estaViva(u) && estaViva(antes.mesa.unidades[i]) ? de(u.instanciaId, 'se perdió, no llegó desde las reservas a tiempo') : []
      )
    default:
      return usadas
  }
}
