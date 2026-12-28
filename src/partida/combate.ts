import type { Lado, Pulgadas, Punto, UnidadEnMesa } from '../types/tablero'
import { terrenoDePiezas } from '../data/tablero/footprints'
import { enCampo, trabadaCon } from '../engine/ataque'
import { distancia, distanciaEntrePuntos, enObjetivo, faltaParaObjetivo, parteEnObjetivo } from '../engine/geometria'
import { resolverUnidad } from '../engine/informe'
import type { Aptitud } from './fases'
import { estaHecha } from './fases'
import { vigentesEn } from './misEstratagemas'
import type { EstadoUnidadFase, Partida, PasoCombate } from './tipos'

// ─── Pasos de la fase de combate (sección 12) ────────────────────────────────
//
// Agruparse → combatir → consolidar. En el primero y el último mueve todo un bando y
// después el otro, partiendo por quien tiene el turno; en el del medio se alternan. Los
// pasos en que nadie tiene nada que hacer se saltan.
//
// Las reglas hablan de miniaturas y aquí cada unidad es una ficha: lo que se exige a
// cada miniatura se le pide a la ficha.

/** Ya está en contacto: no se puede acercar más. */
const CONTACTO: Pulgadas = 0.1
/** Hasta dónde se eligen blancos de agruparse sin estar trabada (12.03). */
const BLANCO_AGRUPARSE: Pulgadas = 5
const BLANCO_CONSOLIDAR: Pulgadas = 3

const otro = (l: Lado): Lado => (l === 'propio' ? 'oponente' : 'propio')

/** Las partidas guardadas antes no lo traen: siguen en el paso de combatir. */
export function pasoDe(p: Partida): PasoCombate {
  return p.juego.combate ?? { paso: 'combatir', lado: p.juego.turnoDe, aptas: [], combatieron: [], replica: [] }
}

const hecha = (p: Partida, u: UnidadEnMesa) => estaHecha(p.juego.estadoFase[u.instanciaId])
const trabas = (p: Partida, u: UnidadEnMesa) => trabadaCon(u, p.mesa.unidades)
/** La marca dura hasta su próximo turno, pero solo vale en el que cargó. */
const cargo = (p: Partida, u: UnidadEnMesa) => u.bando === p.juego.turnoDe && u.marcas.includes('ha_cargado')
const enemigosA = (p: Partida, u: UnidadEnMesa, d: Pulgadas) =>
  p.mesa.unidades.filter(e => e.bando !== u.bando && enCampo(e) && distancia(u, e) <= d)

/** 3", o 6" con Acometida apabullante. */
export function alcanceDeCombate(p: Partida, id: string): Pulgadas {
  return vigentesEn(p, id).some(e => e.id === 'acometida-apabullante') ? 6 : 3
}

// ─── Quién combate (12.04) ───────────────────────────────────────────────────

/** Sin estar trabada, puede combatir a la carrera si tiene a quién llegar (12.06). */
export function puedeCombatir(u: UnidadEnMesa, p: Partida): boolean {
  if (!enCampo(u)) return false
  const c = pasoDe(p)
  if (c.paso === 'consolidar') return c.replica.includes(u.instanciaId) && trabas(p, u).length > 0
  if (c.paso !== 'combatir' || hecha(p, u) || (c.aLaCarrera && c.aLaCarrera !== u.instanciaId)) return false
  if (trabas(p, u).length > 0) return true
  return c.aptas.includes(u.instanciaId) && enemigosA(p, u, BLANCO_AGRUPARSE).length > 0
}

/** A quién le toca elegir unidad para combatir: primero las que cargaron, que son del
 *  jugador activo; después se alternan. Tras las cargas sigue el rival; sin cargas, parte
 *  el activo. */
function eligeCombate(p: Partida): Lado | null {
  const activo = p.juego.turnoDe
  const aptas = p.mesa.unidades.filter(u => puedeCombatir(u, p))
  const hay = (l: Lado) => aptas.some(u => u.bando === l)
  if (!hay(activo)) return hay(otro(activo)) ? otro(activo) : null
  if (!hay(otro(activo)) || aptas.some(u => cargo(p, u))) return activo
  // `estadoFase` conserva el orden en que combatieron.
  const ultimoId = Object.keys(p.juego.estadoFase).pop()
  const ultima = p.mesa.unidades.find(u => u.instanciaId === ultimoId)
  return ultima?.bando === activo ? otro(activo) : activo
}

/** Las que quedaron trabadas por una consolidación y tienen que responder ya (12.08). */
const replicas = (p: Partida) => p.mesa.unidades.filter(u => pasoDe(p).paso === 'consolidar' && puedeCombatir(u, p))

/** A quién le toca en la fase de combate; null si ya no queda nada. */
export function quienActua(p: Partida): Lado | null {
  const c = pasoDe(p)
  if (c.paso === 'combatir') return eligeCombate(p)
  if (c.paso === 'fin') return null
  return replicas(p)[0]?.bando ?? c.lado
}

// ─── Agruparse y consolidar ──────────────────────────────────────────────────

export type ModoConsolidar = 'continuada' | 'trabarse' | 'objetivo'

function objetivosCerca(p: Partida, u: UnidadEnMesa) {
  const terreno = terrenoDePiezas(p.mesa.piezas)
  return p.mesa.objetivos.filter(o => faltaParaObjetivo(u, o, terreno) <= BLANCO_CONSOLIDAR)
}

/** No se elige: depende de lo que tenga cerca (12.08). */
export function modoConsolidar(p: Partida, u: UnidadEnMesa): ModoConsolidar | null {
  if (trabas(p, u).length > 0) return 'continuada'
  if (enemigosA(p, u, BLANCO_CONSOLIDAR).length > 0) return 'trabarse'
  return objetivosCerca(p, u).length > 0 ? 'objetivo' : null
}

/** Está combatiendo a la carrera, o tiene que hacerlo, y le falta acercarse. */
const correACombatir = (p: Partida, u: UnidadEnMesa) =>
  pasoDe(p).paso === 'combatir' && puedeCombatir(u, p) && trabas(p, u).length === 0

/** ¿Tiene ahora un movimiento de agruparse o de consolidar que le sirva? */
export function puedeMoverEnCombate(p: Partida, u: UnidadEnMesa): boolean {
  const c = pasoDe(p)
  if (c.paso === 'combatir') return correACombatir(p, u)
  if (c.paso === 'fin' || !enCampo(u) || u.bando !== c.lado || hecha(p, u) || replicas(p).length > 0) return false
  const cercanas = trabas(p, u)
  if (c.paso === 'agruparse') {
    if (cercanas.length > 0) return cercanas.every(e => distancia(u, e) > CONTACTO)
    return cargo(p, u) && enemigosA(p, u, BLANCO_AGRUPARSE).length > 0
  }
  if (!c.aptas.includes(u.instanciaId)) return false
  const modo = modoConsolidar(p, u)
  if (modo === 'continuada') return cercanas.every(e => distancia(u, e) > CONTACTO)
  if (modo !== 'objetivo') return modo !== null
  const terreno = terrenoDePiezas(p.mesa.piezas)
  return objetivosCerca(p, u).some(o => parteEnObjetivo(u, o, terreno) < 1)
}

/** Por qué no puede terminar ahí, o null si puede. */
export function motivoNoMueve(p: Partida, u: UnidadEnMesa, pos: Punto): string | null {
  const alcance = alcanceDeCombate(p, u.instanciaId)
  if (distanciaEntrePuntos(u.pos, pos) > alcance + 0.05) return `Mueve ${alcance}" como máximo.`
  const alla = { ...u, pos }
  const antes = trabas(p, u)
  const despues = trabas(p, alla)
  const modo = pasoDe(p).paso === 'consolidar' ? modoConsolidar(p, u) : null

  if (modo === 'objetivo') {
    const terreno = terrenoDePiezas(p.mesa.piezas)
    if (despues.length > 0) return 'Consolida hacia el objetivo: no puede terminar trabada.'
    return objetivosCerca(p, u).some(
      o => enObjetivo(alla, o, terreno) && parteEnObjetivo(alla, o, terreno) >= parteEnObjetivo(u, o, terreno)
    )
      ? null
      : 'Tiene que terminar dentro del objetivo que tiene a 3" o menos.'
  }

  if (despues.length === 0) return 'Tiene que terminar trabada: a 2" o menos de un enemigo.'
  const suelta = antes.find(e => !despues.includes(e))
  if (suelta) return `Tiene que seguir trabada con ${resolverUnidad(suelta)?.nombre ?? 'el mismo enemigo'}.`
  // Trabada, los blancos son todos los que la traban; si no, los que elija entre los cercanos.
  const cerca = enemigosA(p, u, modo === 'trabarse' ? BLANCO_CONSOLIDAR : BLANCO_AGRUPARSE)
  const blancos = antes.length > 0 ? antes : despues.filter(e => cerca.includes(e))
  if (blancos.length === 0) return `Solo puede ir hacia un enemigo que esté a ${modo === 'trabarse' ? 3 : 5}" o menos.`
  const cercano = blancos.reduce((a, b) => (distancia(u, b) < distancia(u, a) ? b : a))
  return distancia(alla, cercano) < distancia(u, cercano) - 0.01
    ? null
    : `Tiene que terminar más cerca de ${resolverUnidad(cercano)?.nombre ?? 'el enemigo'}.`
}

export function aptitudCombate(p: Partida, u: UnidadEnMesa): Aptitud {
  const { paso, lado } = pasoDe(p)
  if (puedeMoverEnCombate(p, u)) {
    const n = alcanceDeCombate(p, u.instanciaId)
    if (paso === 'combatir') return { apta: true, texto: `Combate a la carrera: arrástrala hasta ${n}" para trabarse, y después ataca.` }
    if (paso === 'agruparse') return { apta: true, texto: `Puede agruparse: arrástrala hasta ${n}" más cerca del enemigo.` }
    const modo = modoConsolidar(p, u)
    return {
      apta: true,
      texto:
        modo === 'objetivo'
          ? `Puede consolidar: arrástrala hasta ${n}" para entrar al objetivo.`
          : modo === 'trabarse'
            ? `Puede consolidar: arrástrala hasta ${n}" para trabarse. Si ese enemigo no ha combatido, te responde.`
            : `Puede consolidar: arrástrala hasta ${n}" más cerca del enemigo.`,
    }
  }
  if (puedeCombatir(u, p)) {
    return { apta: true, texto: paso === 'consolidar' ? 'La trabaron al consolidar: le toca combatir.' : 'Toca «Combatir» y elige a quién ataca.' }
  }
  const trabada = trabas(p, u).length > 0
  const texto =
    paso === 'combatir'
      ? 'No está trabada: no combate.'
      : paso === 'fin'
        ? 'La fase de combate terminó.'
        : u.bando !== lado
          ? 'Todavía no le toca mover.'
          : trabada
            ? 'Ya está en contacto: no mueve.'
            : paso === 'agruparse'
              ? 'No está trabada ni cargó: no se agrupa.'
              : 'No tiene hacia dónde consolidar.'
  return { apta: false, texto }
}

// ─── Avanzar ─────────────────────────────────────────────────────────────────

/** Pasa al siguiente paso en que alguien tenga algo que hacer. */
export function siguientePaso(p: Partida): Partida {
  const activo = p.juego.turnoDe
  const orden: Pick<PasoCombate, 'paso' | 'lado'>[] = [
    { paso: 'agruparse', lado: activo },
    { paso: 'agruparse', lado: otro(activo) },
    { paso: 'combatir', lado: activo },
    { paso: 'consolidar', lado: activo },
    { paso: 'consolidar', lado: otro(activo) },
    { paso: 'fin', lado: activo },
  ]
  const c = pasoDe(p)
  const i = p.juego.combate === null ? -1 : orden.findIndex(o => o.paso === c.paso && (c.paso === 'combatir' || o.lado === c.lado))
  // Las aptas para combatir lo son desde el inicio del paso, aunque después se suelten.
  const aptas = new Set([
    ...c.aptas,
    ...c.combatieron,
    ...p.mesa.unidades.filter(u => enCampo(u) && (trabas(p, u).length > 0 || cargo(p, u))).map(u => u.instanciaId),
  ])
  const en = (o: (typeof orden)[number]): Partida => ({
    ...p,
    juego: {
      ...p.juego,
      estadoFase: {},
      combate: {
        ...o,
        aptas: o.paso === 'agruparse' ? [] : c.paso === 'consolidar' ? c.aptas : [...aptas],
        combatieron: c.combatieron,
        replica: [],
      },
    },
  })
  for (const o of orden.slice(i + 1)) {
    const q = en(o)
    const hay =
      o.paso === 'fin' ||
      (o.paso === 'combatir' ? eligeCombate(q) !== null : q.mesa.unidades.some(u => puedeMoverEnCombate(q, u)))
    if (hay) return q
  }
  return p
}

/** Anota lo que hizo una unidad en la fase de combate. `antes`: la mesa antes de mover. */
export function anotarCombate(antes: Partida, p: Partida, id: string, estado: EstadoUnidadFase): Partida {
  const c = pasoDe(p)
  const con = (combate: PasoCombate, marcar = true): Partida => ({
    ...p,
    juego: { ...p.juego, combate, estadoFase: marcar ? { ...p.juego.estadoFase, [id]: estado } : p.juego.estadoFase },
  })
  // Agruparse a la carrera es parte de su combate: sigue pendiente, y nadie más elige.
  if (c.paso === 'combatir' && estado.accion === 'agrupo') return con({ ...c, aLaCarrera: id }, false)

  const combatieron = c.combatieron.includes(id) ? c.combatieron : [...c.combatieron, id]
  if (c.paso === 'combatir') {
    const q = con({ ...c, aLaCarrera: undefined, combatieron })
    return eligeCombate(q) === null ? siguientePaso(q) : q
  }
  if (c.paso === 'consolidar' && c.replica.includes(id)) {
    // Responder no le quita su propia consolidación.
    const aptas = c.aptas.includes(id) ? c.aptas : [...c.aptas, id]
    return con({ ...c, aptas, combatieron, replica: c.replica.filter(x => x !== id) }, false)
  }
  if (estado.accion === 'consolido') {
    const era = antes.mesa.unidades.find(u => u.instanciaId === id)
    const ahora = p.mesa.unidades.find(u => u.instanciaId === id)
    if (era && ahora && modoConsolidar(antes, era) === 'trabarse') {
      const replica = trabas(p, ahora).map(e => e.instanciaId).filter(x => !c.combatieron.includes(x))
      return con({ ...c, replica })
    }
  }
  return con(c)
}
