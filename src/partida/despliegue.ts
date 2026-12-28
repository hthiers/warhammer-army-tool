import type { AdjuntoEnMesa, Lado, MedidasMesa, Punto, UnidadEnMesa, ZonaDespliegue } from '../types/tablero'
import { FACCIONES_MAP } from '../data/facciones'
import { radioPorMiniaturas } from '../data/tablero/estadoTablero'
import { puntoEnPoligono } from '../engine/geometria'
import type { EjercitoPartida, Partida, UnidadDeLista } from './tipos'
import { hayLugar, perfilDe } from './ejercito'
import { HOLGURA, cabeEnZona, caja, zonaDe } from './zonas'
import { enCampo } from '../engine/ataque'
import { reservasIA } from './reservas'
import { sugerirUbicaciones } from './sugerencia'

// ─── Despliegue inicial ──────────────────────────────────────────────────────
//
// Coloca cada ejército dentro de su zona, sin superponer fichas. Las tuyas parten en
// filas desde tu borde y las ajustas arrastrando (o con las ubicaciones sugeridas);
// la IA usa siempre las sugeridas para su bando (ver sugerencia.ts).

const PASO_BUSQUEDA = 0.5

function unidadesDe(e: EjercitoPartida, bando: Lado): UnidadEnMesa[] {
  const faccion = FACCIONES_MAP[e.faccionId]
  if (!faccion) return []
  const esPersonaje = (x: UnidadDeLista) => !!perfilDe(faccion, x)?.palabrasClave.includes('Personaje')
  const unidos = e.unidades.filter(u => {
    const destino = e.unidades.find(x => x.id === u.lideraA)
    return destino && hayLugar(faccion, e.unidades, u, destino)
  })
  return e.unidades.flatMap(u => {
    if (unidos.includes(u)) return []
    const perfil = faccion.unidades.find(x => x.id === u.unidadId)
    if (!perfil) return []
    const adjuntos: AdjuntoEnMesa[] = unidos
      .filter(x => x.lideraA === u.id)
      // El séquito cuenta como tropa: recibe el daño antes que los personajes.
      .sort((a, b) => Number(esPersonaje(a)) - Number(esPersonaje(b)))
      .map(x => {
        const { HER } = perfilDe(faccion, x)!.stats
        return {
          unidadId: x.unidadId, miniaturas: x.miniaturas, iniciales: x.miniaturas, her: HER, heridasRestantes: HER,
          // La IA prefiere el Orbe a la flecha de taquiones cuando lidera a otros.
          ...(bando === 'oponente' && x.unidadId === 'senorSupremo' && { orbe: '' }),
        }
      })
    const miniaturas = u.miniaturas + adjuntos.reduce((s, a) => s + a.miniaturas, 0)
    return [
      {
        // Con prefijo de bando: una misma lista puede jugar en los dos lados.
        instanciaId: `${bando}-${u.id}`,
        unidadId: u.unidadId,
        faccionId: e.faccionId,
        bando,
        pos: { x: 0, y: 0 },
        radio: radioPorMiniaturas(miniaturas),
        miniaturas,
        miniaturasIniciales: miniaturas,
        heridasRestantes: perfil.stats.HER,
        marcas: [],
        ...(adjuntos.length > 0 && { adjuntos }),
      },
    ]
  })
}

/**
 * Recorre la zona en filas desde tu borde hacia el centro, de izquierda a derecha,
 * y pone cada ficha en el primer hueco libre. Las más grandes van primero, para que
 * las chicas rellenen.
 */
function colocarEnZona(unidades: UnidadEnMesa[], zona: ZonaDespliegue, medidas: MedidasMesa): UnidadEnMesa[] {
  const { x0, x1, y0, y1 } = caja(zona.poligono)
  const desdeAbajo = zona.rol === 'defensor'
  const puestas: UnidadEnMesa[] = []
  const orden = [...unidades].sort((a, b) => b.radio - a.radio)

  for (const u of orden) {
    let pos: Punto | null = null
    const r = u.radio
    for (let k = 0; !pos && k * PASO_BUSQUEDA <= y1 - y0; k++) {
      const y = desdeAbajo ? y0 + r + HOLGURA + k * PASO_BUSQUEDA : y1 - r - HOLGURA - k * PASO_BUSQUEDA
      for (let x = x0 + r + HOLGURA; x <= x1 - r - HOLGURA; x += PASO_BUSQUEDA) {
        const c = { x, y }
        if (!cabeEnZona(c, r, zona.poligono)) continue
        const choca = puestas.some(o => Math.hypot(o.pos.x - x, o.pos.y - y) < o.radio + r + HOLGURA)
        if (!choca) {
          pos = c
          break
        }
      }
    }
    // Sin hueco (zona llena): al centro de tu borde; se ajusta a mano.
    puestas.push({ ...u, pos: pos ?? { x: medidas.ancho / 2, y: desdeAbajo ? y0 + r : y1 - r } })
  }
  // Devuelve en el orden de la lista, no en el de colocación.
  return unidades.map(u => puestas.find(p => p.instanciaId === u.instanciaId)!)
}

/** Ambos ejércitos desplegados: el tuyo en filas, el de la IA según la sugerencia. */
export function desplegarTodo(p: Partida): UnidadEnMesa[] {
  const { ejercito, enemigo } = p.preparacion
  const res: UnidadEnMesa[] = []
  for (const [e, bando] of [
    [ejercito, 'propio'],
    [enemigo, 'oponente'],
  ] as const) {
    if (!e) continue
    const zona = zonaDe(p, bando)
    const us = unidadesDe(e, bando)
    const enFilas = zona ? colocarEnZona(us, zona, p.mesa.medidas) : us
    // Si la sugerencia no logra ubicar a todas (zona repleta), quedan las filas.
    if (bando === 'propio') {
      res.push(...enFilas)
      continue
    }
    const guardadas = reservasIA(p, us)
    const enMesa = us.filter(u => !guardadas.has(u.instanciaId))
    const puestas = new Map((sugerirUbicaciones(p, bando, enMesa) ?? []).map(u => [u.instanciaId, u]))
    res.push(
      ...enFilas.map(u =>
        guardadas.has(u.instanciaId) ? { ...u, marcas: ['en_reserva' as const] } : puestas.get(u.instanciaId) ?? u
      )
    )
  }
  return res
}

/** Ids de tus unidades cuyo centro quedó fuera de tu zona. */
export function fueraDeZona(p: Partida): string[] {
  const zona = zonaDe(p, 'propio')
  if (!zona) return []
  return p.mesa.unidades
    .filter(u => u.bando === 'propio' && enCampo(u) && !puntoEnPoligono(u.pos, zona.poligono))
    .map(u => u.instanciaId)
}
