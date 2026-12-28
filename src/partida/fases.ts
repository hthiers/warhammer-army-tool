import type { Unidad } from '../types'
import type { Fase, MarcaEstado, UnidadEnMesa } from '../types/tablero'
import type { Contexto } from '../engine/ataque'
import { blancosDe, enCampo, estaViva, trabadaCon } from '../engine/ataque'
import { distancia } from '../engine/geometria'
import { heridasTotales } from '../engine/heridas'
import { resolverUnidad } from '../engine/informe'
import type { EstadoUnidadFase } from './tipos'

// ─── Qué puede hacer cada unidad en cada fase ────────────────────────────────
//
// Reglas de rules/03-ronda-y-fases.md y rules/01-movimiento.md. La app recuerda y
// ordena; no decide por ti: siempre puedes pasar de fase con unidades pendientes.

/** Distancia máxima para declarar una carga. */
const DISTANCIA_CARGA = 12

export { estaViva, trabadaCon }

export function aMitadDeEfectivos(u: UnidadEnMesa, perfil: Unidad): boolean {
  const iniciales = u.miniaturasIniciales ?? u.miniaturas
  // Con una sola miniatura, la mitad se mide en heridas.
  if (iniciales === 1) return heridasTotales(u, perfil.stats.HER) * 2 <= perfil.stats.HER
  return u.miniaturas * 2 <= iniciales
}

const tieneArma = (perfil: Unidad, regla: RegExp) => perfil.distancia.some(a => regla.test(a.especial ?? ''))
const ASALTO = /\basalto\b/i
/** [PISTOLA] y [A QUEMARROPA] son lo mismo (24.27); las fichas usan «Pistola». */
const A_QUEMARROPA = /pistola|a quemarropa/i

/** Estados a medio resolver: ya tiró el dado, falta mover. */
export function estaHecha(e: EstadoUnidadFase | undefined): boolean {
  return e !== undefined && !['avanza', 'carga', 'huye'].includes(e.accion)
}

export interface Aptitud {
  /** Tiene algo que hacer en la fase: cuenta como pendiente. */
  apta: boolean
  /** Qué puede hacer, o por qué no. */
  texto: string
}

const no = (texto: string): Aptitud => ({ apta: false, texto })
const si = (texto: string): Aptitud => ({ apta: true, texto })

export function aptitud(u: UnidadEnMesa, fase: Fase, ctx: Omit<Contexto, 'modo'>): Aptitud {
  const { unidades } = ctx
  const perfil = resolverUnidad(u)
  if (!perfil || !enCampo(u)) return no('No está en el campo de batalla.')
  const trabas = trabadaCon(u, unidades)
  const trabada = trabas.length > 0
  const avanzo = u.marcas.includes('avanzada')
  const retrocedio = u.marcas.includes('retrocedida')
  const puede = ctx.permisos?.(u)

  switch (fase) {
    case 'mando':
      if (u.marcas.includes('acobardada') || aMitadDeEfectivos(u, perfil)) {
        return si(
          `${u.marcas.includes('acobardada') ? 'Está acobardada' : 'Está a mitad de efectivos o menos'}: tira 2D6 e iguala o supera su Liderazgo (${perfil.stats.LID}).`
        )
      }
      return no('No necesita tirada de acobardamiento.')

    case 'movimiento':
      return si(
        trabada
          ? u.marcas.includes('acobardada')
            ? 'Está trabada y acobardada: solo puede retroceder con «Huida», o quedarse quieta.'
            : `Está trabada: si la arrastras, retrocede${puede?.dispararTrasRetroceder ? ', y aun así podrá disparar y cargar' : ', y este turno no podrá disparar ni cargar'}. Rodeada, puede salir con «Huida», pasando por encima. O déjala quieta.`
          : 'Arrástrala para moverla, o elige Avanzar o Quieta.'
      )

    case 'disparo': {
      if (perfil.distancia.length === 0) return no('No tiene armas a distancia.')
      if (retrocedio && !puede?.dispararTrasRetroceder) return no('Retrocedió este turno: no puede disparar.')
      if (avanzo && !puede?.dispararTrasAvanzar && !tieneArma(perfil, ASALTO)) return no('Avanzó este turno y no tiene armas de Asalto.')
      if (trabada) {
        const grande = perfil.palabrasClave.some(k => k === 'Monstruo' || k === 'Vehículo')
        if (avanzo) return no('Está trabada y avanzó: no puede disparar.')
        if (!grande && !tieneArma(perfil, A_QUEMARROPA)) return no('Está trabada y no tiene armas de Pistola.')
      }
      const n = blancosDe(u, { ...ctx, modo: 'disparo' }).length
      if (n === 0) return no('No tiene enemigos visibles a su alcance.')
      return si(`${n} ${n === 1 ? 'blanco' : 'blancos'} a tiro. Toca «Disparar» y elige a quién.`)
    }

    case 'carga': {
      if (trabada) return no('Ya está trabada: no puede cargar.')
      if (avanzo && !puede?.cargarTrasAvanzar) return no('Avanzó este turno: no puede cargar.')
      if (retrocedio && !puede?.cargarTrasRetroceder) return no('Retrocedió este turno: no puede cargar.')
      const cerca = unidades.filter(e => e.bando !== u.bando && enCampo(e) && distancia(u, e) <= DISTANCIA_CARGA)
      if (cerca.length === 0) return no('No hay enemigos a 12" o menos.')
      const repite = perfil.habilidades.some(h => h.nombre === 'Valor imparable')
      return si(`Puede cargar: tira 2D6${repite ? ' (puedes repetir la tirada por su Capitán)' : ''} y arrástrala hasta el enemigo.`)
    }

    // Depende del paso en que va la fase: `aptitudCombate`, en combate.ts.
    case 'combate':
      return no('')

    case 'final':
      return no('El turno está por terminar.')
  }
}

/** Qué se hace en la fase, para la barra. */
export const GUIA_FASE: Record<Fase, { tuya: string; vacia: string }> = {
  mando: {
    tuya: 'Haz las tiradas de acobardamiento y usa tus habilidades de mando.',
    vacia: 'Ambos ganaron 1 PM. Usa tus habilidades de mando y sigue.',
  },
  movimiento: {
    tuya: 'Mueve tus unidades. Las que no toques se quedan quietas.',
    vacia: 'Todas tus unidades movieron.',
  },
  disparo: { tuya: 'Dispara con tus unidades.', vacia: 'Nadie más puede disparar.' },
  carga: { tuya: 'Declara tus cargas.', vacia: 'Nadie más puede cargar.' },
  combate: { tuya: 'Combate con tus unidades trabadas.', vacia: 'Nadie más tiene que combatir.' },
  final: { tuya: '', vacia: 'Suma los puntos de victoria de este turno en el marcador y pasa el turno.' },
}

/** Marca que deja cada acción por el resto del turno. */
export const MARCA_DE_ACCION: Partial<Record<EstadoUnidadFase['accion'], MarcaEstado>> = {
  avanza: 'avanzada',
  retrocedio: 'retrocedida',
  cargo: 'ha_cargado',
}
