import type { RolIA, Unidad } from '../types'
import type { PosturaId } from '../types/misiones'
import type { Lado, ObjetivoMesa, Pulgadas, Punto, Terreno, UnidadEnMesa } from '../types/tablero'
import { terrenoDePiezas } from '../data/tablero/footprints'
import {
  RANGO_OBJETIVO,
  alcanceArma,
  distancia,
  distanciaAPunto,
  distanciaEntrePuntos,
  enCobertura,
  lineaDeVisionPuntos,
  movimiento,
  puntoEnPoligono,
} from '../engine/geometria'
import { estaOculta, seRefugia } from '../engine/ataque'
import { resolverUnidad } from '../engine/informe'
import { anchoDePaso, atraviesaDenso, chocaConDenso, elementosDensos } from '../engine/rutas'
import type { Partida } from './tipos'
import { HOLGURA, cabeEnZona, caja, rolDe, zonaDe } from './zonas'

// ─── Ubicaciones sugeridas ───────────────────────────────────────────────────
//
// Reparte un ejército en su zona según el rol de cada unidad: evalúa una rejilla de
// posiciones y se queda con la de mejor puntaje. Es determinista, sin red, y sirve
// para los dos bandos. A propósito no mira las unidades del rival: ninguno de los
// dos debería desplegar sabiendo dónde quedó el otro.

const PASO: Pulgadas = 1
/** Separación de los puntos de la zona enemiga desde donde se mide la exposición. */
const PASO_EXPOSICION: Pulgadas = 4

interface Pesos {
  /** Llegar pronto a un objetivo. */
  objetivo: number
  /** Ver objetivos dentro del alcance de sus armas (tras un movimiento). */
  tiro: number
  cobertura: number
  /** Penaliza ser visible desde la zona enemiga. */
  oculta: number
  /** Positivo: hacia el frente. Negativo: hacia el borde propio. */
  avance: number
  /** Quedar junto a la unidad que acompaña. */
  apoyo: number
}

const PESOS: Record<RolIA, Pesos> = {
  linea: { objetivo: 5, tiro: 0.5, cobertura: 1.5, oculta: 1.5, avance: 0.5, apoyo: 0 },
  disparo: { objetivo: 0, tiro: 4, cobertura: 2, oculta: 2, avance: -1, apoyo: 0 },
  asalto: { objetivo: 1.5, tiro: 0, cobertura: 0.5, oculta: 3, avance: 3, apoyo: 0 },
  soporte: { objetivo: 0, tiro: 0, cobertura: 1, oculta: 2, avance: -1, apoyo: 6 },
  mando: { objetivo: 0, tiro: 0, cobertura: 1, oculta: 1.5, avance: -0.5, apoyo: 6 },
}

/** Cuánto pesan los objetivos y el empuje según la disposición de la fuerza. */
const POSTURA: Record<PosturaId, { objetivo: number; avance: number }> = {
  hold: { objetivo: 1.3, avance: 1 },
  priority: { objetivo: 1.3, avance: 0.8 },
  purge: { objetivo: 0.8, avance: 1.4 },
  disruption: { objetivo: 1, avance: 1.2 },
  recon: { objetivo: 1.1, avance: 1.2 },
}

/** Si el rival juega primero, quedar a la vista cuesta más. */
const FACTOR_RIVAL_PRIMERO = 1.4

const ORDEN_ROL: Record<RolIA, number> = { linea: 0, disparo: 1, asalto: 2, mando: 4, soporte: 5 }

// ─── Datos de la unidad ──────────────────────────────────────────────────────

/** Rol de la unidad; si el perfil no lo trae, se deduce de sus claves y armas. */
export function rolDeUnidad(u: Unidad): RolIA {
  if (u.rolIA) return u.rolIA
  if (u.palabrasClave.includes('Personaje')) return 'mando'
  if (u.palabrasClave.includes('Línea de Batalla')) return 'linea'
  return alcanceMaximo(u) >= 18 ? 'disparo' : 'asalto'
}

function alcanceMaximo(u: Unidad): Pulgadas {
  const rangos = u.distancia.filter(a => !a.opcional).map(a => alcanceArma(a.rango))
  return Math.max(0, ...rangos.filter((r): r is number => typeof r === 'number'))
}

function puedeAcompanar(u: Unidad, anfitriona: Unidad): boolean {
  return u.adjunta?.unidades.includes(anfitriona.nombre) ?? false
}

// ─── Puntaje ─────────────────────────────────────────────────────────────────

interface Pieza {
  u: UnidadEnMesa
  perfil: Unidad
  rol: RolIA
  /** Unidad a la que acompaña por la regla de unidades adjuntas. */
  anfitriona?: string
}

function puntosDeZona(poligono: Punto[], paso: Pulgadas): Punto[] {
  const { x0, x1, y0, y1 } = caja(poligono)
  const res: Punto[] = []
  for (let y = y0 + paso / 2; y < y1; y += paso) {
    for (let x = x0 + paso / 2; x < x1; x += paso) {
      if (puntoEnPoligono({ x, y }, poligono)) res.push({ x, y })
    }
  }
  return res
}

/** Fracción de la zona enemiga desde la que se ve el punto, de 0 a 1. */
function exposicion(c: Punto, miradas: Punto[], terreno: Terreno[]): number {
  if (miradas.length === 0) return 0
  return miradas.filter(m => lineaDeVisionPuntos(m, c, terreno)).length / miradas.length
}

/**
 * Asigna acompañantes: cada unidad guardaespaldas admite un líder y un apoyo
 * (rules/04-unidades-adjuntas.md).
 */
function asignarAnfitrionas(piezas: Pieza[]): void {
  const ocupadas = new Set<string>()
  for (const p of piezas) {
    if (!p.perfil.adjunta) continue
    const tipo = p.perfil.adjunta.rol
    const libre = piezas.find(
      a => a !== p && puedeAcompanar(p.perfil, a.perfil) && !ocupadas.has(`${a.u.instanciaId}/${tipo}`)
    )
    if (!libre) continue
    p.anfitriona = libre.u.instanciaId
    ocupadas.add(`${libre.u.instanciaId}/${tipo}`)
  }
}

/** Quién se queda en el objetivo local: la línea más lenta y, si no hay, tiradores. */
function elegirGuardiana(piezas: Pieza[]): Pieza | undefined {
  const candidatas = piezas.filter(p => !p.anfitriona && p.perfil.stats.OC > 0)
  for (const rol of ['linea', 'disparo'] as const) {
    const delRol = candidatas.filter(p => p.rol === rol)
    if (delRol.length > 0) {
      return delRol.reduce((a, b) => (movimiento(b.perfil.stats.MOV) < movimiento(a.perfil.stats.MOV) ? b : a))
    }
  }
  return undefined
}

/**
 * Ubicaciones sugeridas para `unidades` (todas de `bando`), en el mismo orden. Solo
 * cambia `pos`. Devuelve `null` si no hay zona o si alguna no cabe.
 */
export function sugerirUbicaciones(p: Partida, bando: Lado, unidades: UnidadEnMesa[]): UnidadEnMesa[] | null {
  const zona = zonaDe(p, bando)
  const zonaRival = zonaDe(p, bando === 'propio' ? 'oponente' : 'propio')
  if (!zona) return null

  const piezas: Pieza[] = []
  for (const u of unidades) {
    const perfil = resolverUnidad(u)
    if (!perfil) return null
    piezas.push({ u, perfil, rol: rolDeUnidad(perfil) })
  }
  asignarAnfitrionas(piezas)
  const guardiana = elegirGuardiana(piezas)

  const mision = p.preparacion.mision
  const postura = POSTURA[(bando === 'propio' ? mision?.posturaPropia : mision?.posturaOponente) ?? 'hold']
  const factorOculta = (mision?.primero ?? 'propio') === bando ? 1 : FACTOR_RIVAL_PRIMERO

  const rol = rolDe(p, bando)
  const terreno = terrenoDePiezas(p.mesa.piezas)
  const esLocal = (o: ObjetivoMesa) => o.tipo === 'local' && o.deRol === rol
  const disputados = p.mesa.objetivos.filter(o => o.tipo !== 'local')
  const blancos = p.mesa.objetivos.filter(o => !esLocal(o))

  const { x0, x1, y0, y1 } = caja(zona.poligono)
  const fondo = y1 - y0
  const centroX = (x0 + x1) / 2
  const miradas = zonaRival ? puntosDeZona(zonaRival.poligono, PASO_EXPOSICION) : []

  // Lo que depende solo de la posición se calcula una vez para todo el ejército.
  const densos = elementosDensos(terreno)
  const rejilla = puntosDeZona(zona.poligono, PASO).map(c => ({
    c,
    expuesta: exposicion(c, miradas, terreno),
    cubierta: terreno.some(t => t.daCobertura && puntoEnPoligono(c, t.poligono)),
    ve: blancos.filter(o => lineaDeVisionPuntos(c, o.pos, terreno)),
    avance: (rol === 'defensor' ? c.y - y0 : y1 - c.y) / fondo,
  }))

  const puestas = new Map<string, UnidadEnMesa>()
  /** Cuántas unidades van ya hacia cada objetivo, para que se repartan. */
  const asignadas = new Map<string, number>()

  // Quien acompaña va justo después de su anfitriona, antes de que otra le quite el lugar.
  const turnoPropio = (x: Pieza) => (x === guardiana ? -1 : ORDEN_ROL[x.rol])
  const turno = (x: Pieza) => {
    const anfitriona = piezas.find(a => a.u.instanciaId === x.anfitriona)
    return anfitriona ? turnoPropio(anfitriona) + 0.5 : turnoPropio(x)
  }
  const orden = [...piezas].sort((a, b) => turno(a) - turno(b) || b.u.radio - a.u.radio)

  for (const x of orden) {
    const { u, perfil } = x
    // Quien acompaña a otra unidad se ubica por ella, sea cual sea su rol.
    const w = x.anfitriona ? PESOS.mando : PESOS[x.rol]
    const mov = Math.max(1, movimiento(perfil.stats.MOV))
    const alcance = alcanceMaximo(perfil) + mov
    const pasaDenso = atraviesaDenso(perfil)
    const refugio = seRefugia(perfil)

    const metas = x === guardiana ? p.mesa.objetivos.filter(esLocal) : disputados
    const pesoObjetivo = (x === guardiana ? Math.max(w.objetivo, 4) : w.objetivo) * postura.objetivo

    const amigas = [...puestas.values()]
    const anfitriona = x.anfitriona ? puestas.get(x.anfitriona) : undefined
    const acompanadas = anfitriona ? [anfitriona] : acompanables(amigas)

    let mejor: { c: Punto; puntaje: number; meta?: string } | null = null
    for (const q of rejilla) {
      const { c } = q
      if (!cabeEnZona(c, u.radio, zona.poligono)) continue
      // Quien no atraviesa el terreno denso no cabe entre sus muros (13.06).
      if (!pasaDenso && chocaConDenso(c, anchoDePaso(u), densos)) continue
      if (amigas.some(a => distanciaEntrePuntos(a.pos, c) < a.radio + u.radio + HOLGURA)) continue

      let puntaje = 0
      let meta: string | undefined
      let valorMeta = 0
      if (pesoObjetivo > 0) {
        for (const o of metas) {
          const falta = Math.max(0, distanciaEntrePuntos(c, o.pos) - u.radio - RANGO_OBJETIVO)
          const valor = 1 / (1 + falta / mov) / (1 + (asignadas.get(o.id) ?? 0))
          if (valor > valorMeta) {
            valorMeta = valor
            meta = o.id
          }
        }
        puntaje += pesoObjetivo * valorMeta
      }
      if (w.tiro > 0 && blancos.length > 0) {
        const aTiro = q.ve.filter(o => distanciaEntrePuntos(c, o.pos) - u.radio <= alcance).length
        puntaje += (w.tiro * aTiro) / blancos.length
      }
      if (w.apoyo > 0 && acompanadas.length > 0) {
        const brecha = Math.min(...acompanadas.map(a => distanciaEntrePuntos(a.pos, c) - a.radio - u.radio))
        puntaje += w.apoyo / (1 + Math.max(0, brecha - HOLGURA) / 3)
      }
      if (q.cubierta && refugio) puntaje += w.cobertura
      puntaje -= w.oculta * factorOculta * q.expuesta
      puntaje += w.avance * (w.avance > 0 ? postura.avance : 1) * q.avance
      // Desempate: hacia el centro, para no amontonarse en una esquina.
      puntaje -= (0.3 * Math.abs(c.x - centroX)) / (centroX - x0)

      if (!mejor || puntaje > mejor.puntaje) mejor = { c, puntaje, meta }
    }
    if (!mejor) return null
    puestas.set(u.instanciaId, { ...u, pos: mejor.c })
    if (mejor.meta) asignadas.set(mejor.meta, (asignadas.get(mejor.meta) ?? 0) + 1)
  }
  return unidades.map(u => puestas.get(u.instanciaId)!)
}

/** A quién se arrima el soporte: línea o mando, como en las directivas de la IA; si
 *  no hay, a cualquiera. */
function acompanables(amigas: UnidadEnMesa[]): UnidadEnMesa[] {
  const preferidas = amigas.filter(a => {
    const perfil = resolverUnidad(a)
    if (!perfil) return false
    const rol = rolDeUnidad(perfil)
    return rol === 'linea' || rol === 'mando'
  })
  return preferidas.length > 0 ? preferidas : amigas
}

// ─── Explicación ─────────────────────────────────────────────────────────────

const BUSCA: Record<RolIA, string> = {
  linea: 'Línea: toma y mantiene objetivos',
  disparo: 'Disparo: busca cobertura y objetivos a tiro',
  asalto: 'Asalto: adelante, pero fuera de la vista enemiga',
  soporte: 'Soporte: atrás, junto a la línea o el mando',
  mando: 'Mando: junto a la unidad que lidera',
}

export interface ExplicacionPosicion {
  nombre: string
  /** Qué busca una unidad de su rol. */
  busca: string
  /** Lo que ofrece la posición en que está ahora. */
  hechos: string[]
}

function nombreObjetivo(o: ObjetivoMesa, esDelBando: boolean): string {
  if (o.tipo === 'central') return 'objetivo central'
  if (o.tipo === 'expansion') return 'objetivo de expansión'
  return esDelBando ? 'objetivo local propio' : 'objetivo local rival'
}

/** Describe la posición actual de una unidad: vale también después de arrastrarla. */
export function explicarPosicion(p: Partida, u: UnidadEnMesa): ExplicacionPosicion | null {
  const perfil = resolverUnidad(u)
  if (!perfil) return null
  const terreno = terrenoDePiezas(p.mesa.piezas)
  const rol = rolDe(p, u.bando)
  const zonaRival = zonaDe(p, u.bando === 'propio' ? 'oponente' : 'propio')
  const rolUnidad = rolDeUnidad(perfil)
  const hechos: string[] = []

  if (terreno.length > 0) {
    if (seRefugia(perfil) && enCobertura(u, terreno)) hechos.push(estaOculta(u, { terreno }) ? 'en cobertura y oculta a más de 15"' : 'en cobertura')
    if (!atraviesaDenso(perfil) && chocaConDenso(u.pos, anchoDePaso(u), elementosDensos(terreno))) {
      hechos.push('encima de terreno denso que no puede atravesar')
    }
    if (zonaRival) {
      const e = exposicion(u.pos, puntosDeZona(zonaRival.poligono, PASO_EXPOSICION), terreno)
      hechos.push(
        e === 0
          ? 'oculta desde la zona rival'
          : `visible desde el ${Math.max(1, Math.round(e * 100))} % de la zona rival`
      )
    }
  }

  // Los que ya alcanza y, además, el más cercano de los que se disputan.
  const porDistancia = p.mesa.objetivos
    .map(o => ({ o, d: distanciaAPunto(u, o.pos), nombre: nombreObjetivo(o, o.deRol === rol) }))
    .sort((a, b) => a.d - b.d)
  for (const x of porDistancia.filter(x => x.d <= RANGO_OBJETIVO)) hechos.push(`al alcance del ${x.nombre}`)
  const disputado = porDistancia.find(x => x.o.tipo !== 'local' && x.d > RANGO_OBJETIVO)
  if (disputado) hechos.push(`a ${pulgadas(disputado.d)} del ${disputado.nombre}`)

  if (rolUnidad === 'disparo') {
    const alcance = alcanceMaximo(perfil)
    const n = p.mesa.objetivos.filter(
      o =>
        !(o.tipo === 'local' && o.deRol === rol) &&
        distanciaAPunto(u, o.pos) <= alcance &&
        lineaDeVisionPuntos(u.pos, o.pos, terreno)
    ).length
    if (n > 0) hechos.push(`${n} ${n === 1 ? 'objetivo' : 'objetivos'} a tiro`)
  }

  if (perfil.adjunta) {
    const junto = p.mesa.unidades
      .filter(a => {
        const otro = a.bando === u.bando && a.instanciaId !== u.instanciaId ? resolverUnidad(a) : undefined
        return otro !== undefined && puedeAcompanar(perfil, otro)
      })
      .sort((a, b) => distancia(u, a) - distancia(u, b))[0]
    if (junto) hechos.push(`a ${pulgadas(distancia(u, junto))} de ${resolverUnidad(junto)!.nombre}, unidad que puede liderar`)
  }

  return { nombre: perfil.nombre, busca: BUSCA[rolUnidad], hechos }
}

function pulgadas(d: Pulgadas): string {
  return `${d.toFixed(1).replace('.0', '').replace('.', ',')}"`
}
