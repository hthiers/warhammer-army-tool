import type { Permisos } from '../engine/ataque'
import type { UnidadEnMesa } from '../types/tablero'
import { resolverUnidad } from '../engine/informe'
import type { Partida } from './tipos'

// ─── Disparar y cargar tras avanzar o retroceder ─────────────────────────────
//
// Las reglas de ejército y de destacamento que levantan esas prohibiciones, para los dos
// bandos. Las de una sola unidad o de estratagemas no están: esas las lleva el jugador.

/** ¿El jugador juega con Doctrinas de Combate? */
export const usaDoctrinas = (p: Partida) => p.preparacion.ejercito?.faccionId === 'spacemarines'

export function permisosDe(p: Partida): (u: UnidadEnMesa) => Permisos {
  return u => {
    const ejercito = u.bando === 'propio' ? p.preparacion.ejercito : p.preparacion.enemigo
    const claves = resolverUnidad(u)?.palabrasClave ?? []
    const con = (...k: string[]) => k.some(x => claves.includes(x))
    const destacamento = (id: string) => ejercito?.destacamentos.includes(id) ?? false
    const marine = con('Adeptus Astartes')
    const doctrina = u.bando === 'propio' && marine ? p.juego.doctrina : null
    const bastion = marine && destacamento('contingente-bastion') && con('Línea de Batalla')
    return {
      dispararTrasAvanzar:
        doctrina === 'devastadora' ||
        bastion ||
        (marine && destacamento('buscadores-padre-forjador')) ||
        (destacamento('manoDinastia') && con('Guerreros Necrones', 'Inmortales')) ||
        (destacamento('arsenalParteestrellas') && con('Vehículo', 'Montada') && con('Necrones')) ||
        (destacamento('conclaveCriptecnologos') && con('Criptecnólogo')),
      dispararTrasRetroceder: doctrina === 'tactica' || bastion,
      cargarTrasAvanzar: doctrina === 'asalto' || bastion,
      cargarTrasRetroceder: doctrina === 'tactica' || bastion,
    }
  }
}
