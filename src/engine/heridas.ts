import type { AdjuntoEnMesa, UnidadEnMesa } from '../types/tablero'

// ─── Heridas ──────────────────────────────────────────────────────────────────
//
// Una unidad no tiene "una barra de vida": tiene N miniaturas de HER heridas cada
// una, y el daño se asigna miniatura a miniatura. Por eso el estado se lleva en
// dos números —cuántas quedan en pie y cuántas heridas le restan a la que está
// recibiendo el daño— y el total se deriva. Guardar solo un total perdería la
// información que de verdad importa en la mesa: cuántos modelos quitas.
//
// Una unidad adjunta (19) es una sola unidad con varios grupos: la guardaespaldas y sus
// personajes. El daño va por grupos y los personajes son los últimos (05.03). En todas
// estas funciones `her` es el HER de la guardaespaldas; el de cada personaje va en su
// propio registro.

interface Grupo {
  miniaturas: number
  iniciales: number
  her: number
  /** Heridas de la miniatura que recibe el daño. */
  restan: number
}

/** Miniaturas en pie sin contar a los personajes unidos. */
export function minisGuardaespaldas(u: UnidadEnMesa): number {
  return u.miniaturas - (u.adjuntos ?? []).reduce((s, a) => s + a.miniaturas, 0)
}

function gruposDe(u: UnidadEnMesa, her: number): Grupo[] {
  const adjuntos = u.adjuntos ?? []
  const iniciales = (u.miniaturasIniciales ?? u.miniaturas) - adjuntos.reduce((s, a) => s + a.iniciales, 0)
  return [
    { miniaturas: minisGuardaespaldas(u), iniciales, her, restan: u.heridasRestantes ?? her },
    ...adjuntos.map(a => ({ miniaturas: a.miniaturas, iniciales: a.iniciales, her: a.her, restan: a.heridasRestantes })),
  ]
}

/** Cambio de estado tras aplicar (o curar) daño. */
export interface EstadoHeridas {
  miniaturas: number
  heridasRestantes: number
  adjuntos?: AdjuntoEnMesa[]
}

function estadoDe(u: UnidadEnMesa, grupos: Grupo[]): EstadoHeridas {
  const [propias, ...otros] = grupos
  return {
    miniaturas: grupos.reduce((s, g) => s + g.miniaturas, 0),
    heridasRestantes: propias.miniaturas > 0 ? propias.restan : 0,
    ...(u.adjuntos && {
      adjuntos: u.adjuntos.map((a, i) => ({
        ...a,
        miniaturas: otros[i].miniaturas,
        heridasRestantes: otros[i].miniaturas > 0 ? otros[i].restan : 0,
      })),
    }),
  }
}

/** Grupo que recibe el próximo daño: 0 es la guardaespaldas, y desde 1 los personajes. */
export function grupoEnTurno(u: UnidadEnMesa, her: number): { indice: number; her: number; restan: number } {
  const grupos = gruposDe(u, her)
  const indice = Math.max(0, grupos.findIndex(g => g.miniaturas > 0))
  return { indice, her: grupos[indice].her, restan: grupos[indice].restan }
}

/** Heridas que le quedan a la miniatura que está recibiendo el daño. */
export function heridasDeLaHerida(u: UnidadEnMesa, her: number): number {
  return grupoEnTurno(u, her).restan
}

/** Heridas que aguantaba la unidad al desplegar, para medir el desgaste. */
export function heridasMaximas(u: UnidadEnMesa, her: number): number {
  return gruposDe(u, her).reduce((s, g) => s + g.iniciales * g.her, 0)
}

/** Heridas que le quedan a la unidad entera. */
export function heridasTotales(u: UnidadEnMesa, her: number): number {
  return gruposDe(u, her).reduce((s, g) => (g.miniaturas > 0 ? s + (g.miniaturas - 1) * g.her + g.restan : s), 0)
}

const herido = (g: Grupo) => g.miniaturas > 0 && g.restan < g.her

/** ¿Hay una miniatura herida que curar? */
export function hayHerida(u: UnidadEnMesa, her: number): boolean {
  return gruposDe(u, her).some(herido)
}

/**
 * Aplica `dano` heridas, quitando miniaturas a medida que se agotan. Un `dano`
 * negativo cura, sin pasar del máximo ni resucitar miniaturas ya retiradas: se
 * recupera solo la que está herida.
 */
export function aplicarDano(u: UnidadEnMesa, her: number, dano: number): EstadoHeridas {
  const grupos = gruposDe(u, her)

  if (dano <= 0) {
    const g = grupos.find(herido)
    if (g) g.restan = Math.min(g.her, g.restan - dano)
    return estadoDe(u, grupos)
  }

  let restante = dano
  for (const g of grupos) {
    while (restante > 0 && g.miniaturas > 0) {
      const absorbe = Math.min(restante, g.restan)
      g.restan -= absorbe
      restante -= absorbe
      if (g.restan === 0) {
        g.miniaturas -= 1
        g.restan = g.her
      }
    }
  }
  return estadoDe(u, grupos)
}

/**
 * Reanima `n` heridas, de a una: primero cura a la miniatura herida, después devuelve una
 * eliminada con 1 herida y la sigue curando, y así. Las guardaespaldas vuelven antes que
 * los personajes. Nunca supera los efectivos iniciales.
 */
export function reanimar(u: UnidadEnMesa, her: number, n: number): UnidadEnMesa {
  const grupos = gruposDe(u, her)
  for (let k = 0; k < n; k++) {
    const g = grupos.find(herido)
    if (g) {
      g.restan += 1
      continue
    }
    const falta = grupos.find(x => x.miniaturas < x.iniciales)
    if (!falta) break
    falta.miniaturas += 1
    falta.restan = 1
  }
  return { ...u, ...estadoDe(u, grupos) }
}
