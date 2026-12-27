import type { Permisos } from '../types'
import type { UnidadEnMesa } from '../types/tablero'
import { enCampo } from '../engine/ataque'
import { resolverUnidad } from '../engine/informe'
import type { Partida } from './tipos'

// ─── Disparar y cargar tras avanzar o retroceder ─────────────────────────────
//
// Las reglas de ejército y de destacamento que levantan esas prohibiciones, para los dos
// bandos, y las de cada ficha (`permisos`). Las de estratagemas las lleva el jugador.

/** ¿El jugador juega con Doctrinas de Combate? */
export const usaDoctrinas = (p: Partida) => p.preparacion.ejercito?.faccionId === 'spacemarines'

const conHabilidad = (p: Partida, nombre: string) =>
  p.mesa.unidades.filter(u => u.bando === 'propio' && enCampo(u) && resolverUnidad(u)?.habilidades.some(h => h.nombre === nombre))

/** Tus unidades con un Capitán: eligen su propia doctrina en cada fase de mando. */
export const conVision = (p: Partida) => conHabilidad(p, 'Visión estratégica')
/** Tus unidades con un Teniente: pueden copiar la que eligió el Capitán. */
export const conSemicompania = (p: Partida) => conHabilidad(p, 'Comandante de semicompañía')

export function permisosDe(p: Partida): (u: UnidadEnMesa) => Permisos {
  return u => {
    const ejercito = u.bando === 'propio' ? p.preparacion.ejercito : p.preparacion.enemigo
    const perfil = resolverUnidad(u)
    const suyos = perfil?.permisos
    const claves = perfil?.palabrasClave ?? []
    const con = (...k: string[]) => k.some(x => claves.includes(x))
    const destacamento = (id: string) => ejercito?.destacamentos.includes(id) ?? false
    const marine = con('Adeptus Astartes')
    const doctrina = u.bando === 'propio' && marine ? (p.juego.doctrinaDe?.[u.instanciaId] ?? p.juego.doctrina) : null
    const bastion = marine && destacamento('contingente-bastion') && con('Línea de Batalla')
    return {
      dispararTrasAvanzar:
        !!suyos?.dispararTrasAvanzar ||
        doctrina === 'devastadora' ||
        bastion ||
        (marine && destacamento('buscadores-padre-forjador')) ||
        (destacamento('manoDinastia') && con('Guerreros Necrones', 'Inmortales')) ||
        (destacamento('arsenalParteestrellas') && con('Vehículo', 'Montada') && con('Necrones')) ||
        (destacamento('conclaveCriptecnologos') && con('Criptecnólogo')),
      dispararTrasRetroceder: !!suyos?.dispararTrasRetroceder || doctrina === 'tactica' || bastion,
      cargarTrasAvanzar: !!suyos?.cargarTrasAvanzar || doctrina === 'asalto' || bastion,
      cargarTrasRetroceder: !!suyos?.cargarTrasRetroceder || doctrina === 'tactica' || bastion,
    }
  }
}
