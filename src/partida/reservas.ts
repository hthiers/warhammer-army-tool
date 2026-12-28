import type { Lado, Punto, UnidadEnMesa } from '../types/tablero'
import { FACCIONES_MAP } from '../data/facciones'
import { terrenoDePiezas } from '../data/tablero/footprints'
import { componentesDe, ocDe } from '../engine/adjuntas'
import { enCampo, estaViva } from '../engine/ataque'
import { controlObjetivo, distancia, distanciaEntrePuntos, faltaParaObjetivo, parteEnObjetivo, tocaPoligono } from '../engine/geometria'
import { resolverUnidad } from '../engine/informe'
import { anchoDePaso, atraviesaDenso, chocaConDenso, elementosDensos } from '../engine/rutas'
import { puntosDe } from './ejercito'
import { rolDeUnidad } from './sugerencia'
import type { Partida } from './tipos'
import { zonaDe } from './zonas'

// ─── Reservas estratégicas (sección 20) ──────────────────────────────────────
//
// Una unidad en reserva sigue en `mesa.unidades` con la marca `en_reserva`; su posición no
// significa nada hasta que llega.

/** Hay que llegar a más de esto de todo enemigo. */
export const LEJOS_DEL_ENEMIGO = 8
/** Y dentro de esto desde un borde, salvo con Despliegue rápido. */
export const BANDA_DEL_BORDE = 6
const ULTIMA_RONDA = 3

export const enReserva = (u: UnidadEnMesa) => estaViva(u) && u.marcas.includes('en_reserva')
export const reservasDe = (p: Partida, bando: Lado) => p.mesa.unidades.filter(u => u.bando === bando && enReserva(u))

const ejercitoDe = (p: Partida, bando: Lado) => (bando === 'propio' ? p.preparacion.ejercito : p.preparacion.enemigo)

// ─── Al desplegar (20.01) ────────────────────────────────────────────────────

/** Tamaño de batalla según los puntos de la lista. Con holgura: los puntos de las fichas
 *  subieron, y una lista de 2000 puede haber quedado un poco pasada. */
function tamano(p: Partida, bando: Lado): 1000 | 2000 | 3000 {
  const e = ejercitoDe(p, bando)
  const pts = e ? puntosDe(FACCIONES_MAP[e.faccionId], e.unidades) : 0
  return pts <= 1100 ? 1000 : pts <= 2200 ? 2000 : 3000
}

const puntos = (u: UnidadEnMesa) => componentesDe(u).reduce((s, c) => s + (c.perfil.pts ?? 0), 0)

export function puntosEnReserva(p: Partida, bando: Lado): { usados: number; maximo: number } {
  return { usados: reservasDe(p, bando).reduce((s, u) => s + puntos(u), 0), maximo: tamano(p, bando) / 2 }
}

export function motivoNoReserva(p: Partida, u: UnidadEnMesa): string | null {
  const { usados, maximo } = puntosEnReserva(p, u.bando)
  return usados + puntos(u) > maximo ? `En reservas caben ${maximo} puntos: van ${usados} y esta unidad vale ${puntos(u)}.` : null
}

const nativo = (u: UnidadEnMesa) =>
  componentesDe(u).every(c => c.miniaturas === 0 || c.perfil.habilidades.some(h => h.nombre === 'Despliegue rápido'))

/** ¿Llega con Despliegue rápido (24.09)? Tiene que tenerlo toda miniatura. */
export function llegaRapido(p: Partida, u: UnidadEnMesa): boolean {
  if (nativo(u)) return true
  // Despliegue en descenso rápido: elige 2, 3 o 4 unidades según el tamaño. Se toman las
  // primeras que hayan partido en reserva y lo necesiten.
  if (!ejercitoDe(p, u.bando)?.destacamentos.includes('fuerza-asalto-orbital')) return false
  const elegidas = (p.juego.enReservaAlInicio ?? reservasDe(p, u.bando).map(x => x.instanciaId)).filter(id => {
    const x = p.mesa.unidades.find(y => y.instanciaId === id)
    return x && x.bando === u.bando && !nativo(x)
  })
  const i = elegidas.indexOf(u.instanciaId)
  return i >= 0 && i < tamano(p, u.bando) / 1000 + 1
}

/** La IA guarda las que tienen Despliegue rápido, sin pasarse del máximo. */
export function reservasIA(p: Partida, unidades: UnidadEnMesa[]): Set<string> {
  let quedan = tamano(p, 'oponente') / 2
  const ids = new Set<string>()
  for (const u of unidades.filter(nativo)) {
    if (puntos(u) > quedan || ids.size + 1 >= unidades.length) continue
    quedan -= puntos(u)
    ids.add(u.instanciaId)
  }
  return ids
}

// ─── Llegar (20.03 y 20.04) ──────────────────────────────────────────────────

export function puedeLlegar(p: Partida, u: UnidadEnMesa): boolean {
  return enReserva(u) && p.juego.ronda >= 2
}

/** ¿Se pierde si no llega en esta ronda? Las reposicionadas no. */
export function ultimaOportunidad(p: Partida, u: UnidadEnMesa): boolean {
  return enReserva(u) && p.juego.ronda === ULTIMA_RONDA && !p.juego.reposicionadas?.includes(u.instanciaId)
}

/** Por qué no puede llegar ahí, o null si puede. */
export function motivoNoInserta(p: Partida, u: UnidadEnMesa, pos: Punto): string | null {
  const { ancho, alto } = p.mesa.medidas
  const alla = { ...u, pos }
  const borde = Math.min(pos.x, pos.y, ancho - pos.x, alto - pos.y)
  if (borde < u.radio - 0.05) return 'Tiene que quedar entera en la mesa.'
  const cerca = p.mesa.unidades.find(e => e.bando !== u.bando && enCampo(e) && distancia(alla, e) <= LEJOS_DEL_ENEMIGO)
  if (cerca) return `Está a 8" o menos de ${resolverUnidad(cerca)?.nombre ?? 'un enemigo'}.`
  if (llegaRapido(p, u)) return null
  // Una ficha más ancha que la banda representa miniaturas que sí caben: basta con que toque el borde.
  if (borde + u.radio > Math.max(BANDA_DEL_BORDE, u.radio * 2) + 0.05) return 'Tiene que quedar entera a 6" o menos de un borde de la mesa.'
  const rival = zonaDe(p, u.bando === 'propio' ? 'oponente' : 'propio')
  if (p.juego.ronda < ULTIMA_RONDA && rival && tocaPoligono(pos, u.radio, rival.poligono)) {
    return 'Antes de la ronda 3 no puede llegar a la zona de despliegue rival.'
  }
  return null
}

/** Un buen lugar donde llegar: hacia un objetivo que no controla, y si es de asalto,
 *  también cerca de alguien a quien cargar. */
export function sugerirInsercion(p: Partida, u: UnidadEnMesa): Punto | null {
  const { ancho, alto } = p.mesa.medidas
  const terreno = terrenoDePiezas(p.mesa.piezas)
  const perfil = resolverUnidad(u)
  const densos = atraviesaDenso(perfil) ? [] : elementosDensos(terreno)
  const enMesa = p.mesa.unidades.filter(enCampo)
  const enemigos = enMesa.filter(e => e.bando !== u.bando)
  const asalto = perfil !== undefined && rolDeUnidad(perfil) === 'asalto'
  const metas = p.mesa.objetivos.filter(o => controlObjetivo(o, enMesa, ocDe, terreno).controlaA !== u.bando)

  let mejor: { pos: Punto; costo: number } | null = null
  for (let x = u.radio; x <= ancho - u.radio; x += 1) {
    for (let y = u.radio; y <= alto - u.radio; y += 1) {
      const pos = { x, y }
      if (motivoNoInserta(p, u, pos) || chocaConDenso(pos, anchoDePaso(u), densos)) continue
      if (enMesa.some(o => distanciaEntrePuntos(pos, o.pos) < u.radio + o.radio)) continue
      const en = { ...u, pos }
      const objetivo = metas.length > 0 ? Math.min(...metas.map(o => faltaParaObjetivo(en, o, terreno) + (1 - parteEnObjetivo(en, o, terreno)) * 3)) : 0
      const enemigo = asalto && enemigos.length > 0 ? Math.min(...enemigos.map(e => distancia(en, e))) : 0
      const costo = asalto ? objetivo * 0.4 + enemigo * 0.6 : objetivo
      if (!mejor || costo < mejor.costo) mejor = { pos, costo }
    }
  }
  return mejor?.pos ?? null
}

/** Al final de la ronda 3 se pierden las que nunca llegaron. */
export function perderReservas(p: Partida): Partida {
  const pierde = (u: UnidadEnMesa) => enReserva(u) && !p.juego.reposicionadas?.includes(u.instanciaId)
  if (!p.mesa.unidades.some(pierde)) return p
  return {
    ...p,
    mesa: { ...p.mesa, unidades: p.mesa.unidades.map(u => (pierde(u) ? { ...u, miniaturas: 0, marcas: [...u.marcas, 'destruida'] } : u)) },
  }
}

/** Estratagemas como «Retirarse y reagruparse», que devuelven una unidad a las reservas. */
export const RETIRA_A_RESERVAS = /^Retira (la|tu|esas) unidad(es)? del campo de batalla y col[óo]ca(la|las) en (la )?reservas? estratégicas?/i
