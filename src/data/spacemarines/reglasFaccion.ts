import type { ReglaFaccion } from '../../types'

export type DoctrinaId = 'devastadora' | 'tactica' | 'asalto'

/** Doctrinas de combate, la regla de ejército del códice de 11.ª. No está en docs/:
 *  resumida de wahapedia.ru/wh40k11ed/factions/space-marines (2026-12-27). */
export const DOCTRINAS_COMBATE: { id: DoctrinaId; nombre: string; efecto: string }[] = [
  { id: 'devastadora', nombre: 'Doctrina Devastadora', efecto: 'Tus armas a distancia tienen [ASALTO]: disparas aunque hayas avanzado.' },
  { id: 'tactica', nombre: 'Doctrina Táctica', efecto: 'Retroceder no te impide disparar ni declarar cargas.' },
  { id: 'asalto', nombre: 'Doctrina de Asalto', efecto: 'Avanzar no te impide declarar cargas.' },
]

export const REGLAS_FACCION: ReglaFaccion[] = [
  {
    id: 'doctrinasCombate',
    nombre: 'Doctrinas de Combate',
    desc: 'Al inicio de tu fase de mando puedes elegir una doctrina. Está activa para tus unidades Adeptus Astartes hasta el inicio de tu próxima fase de mando. Cada una se elige una sola vez por batalla, salvo que otra regla diga lo contrario. ' +
      DOCTRINAS_COMBATE.map(d => `${d.nombre}: ${d.efecto}`).join(' '),
    efectos: DOCTRINAS_COMBATE.map(d => `${d.nombre}: ${d.efecto}`),
  },
  {
    id: 'estrategaTranshumano',
    nombre: 'Estratega transhumano',
    desc: 'Al inicio de la ronda de batalla, si una miniatura con esta habilidad es tu Señor de la Guerra, ganas 1PM.',
  },
]
