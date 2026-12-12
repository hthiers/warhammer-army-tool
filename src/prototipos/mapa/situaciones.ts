import type { Lado, UnidadEnMesa } from '../../types/tablero'
import { radioPorMiniaturas } from '../../data/tablero/estadoTablero'

// ─── Situaciones de prueba fijas ──────────────────────────────────────────────
//
// Las mismas posiciones cada vez, para comparar variantes de UI en igualdad de
// condiciones. Las coordenadas suponen que juegas de DEFENSOR (tu zona abajo);
// si eres atacante, el prototipo las rota 180°.
//
// Tú: Space Marines. La IA: Necrones. Layout 1-A (Take & Hold espejo).

export interface Situacion {
  id: string
  nombre: string
  desc: string
  unidades: UnidadEnMesa[]
}

type Entrada = [unidadId: string, miniaturas: number, x: number, y: number]

function armar(bando: Lado, faccionId: string, entradas: Entrada[]): UnidadEnMesa[] {
  return entradas.map(([unidadId, miniaturas, x, y], i) => ({
    instanciaId: `${bando}-${unidadId}-${i}`,
    unidadId,
    faccionId,
    bando,
    pos: { x, y },
    radio: radioPorMiniaturas(miniaturas),
    miniaturas,
    miniaturasIniciales: miniaturas,
    marcas: [],
  }))
}

const propias = (e: Entrada[]) => armar('propio', 'spacemarines', e)
const enemigas = (e: Entrada[]) => armar('oponente', 'necrones', e)

export const SITUACIONES: Situacion[] = [
  {
    id: 'estandar',
    nombre: 'Ronda 2 · media mesa',
    desc: '6 unidades por bando, sin contacto todavía.',
    unidades: [
      ...propias([
        ['intercesorAsalto', 10, 24, 21],
        ['tenientePrimaris', 1, 19.8, 18.5],
        ['erradicadores', 3, 10, 16],
        ['dreadnoughtBallistus', 1, 34, 17],
        ['batidores', 5, 6, 27],
        ['exterminadores', 5, 31, 26],
      ]),
      ...enemigas([
        ['guerreros', 10, 17, 40],
        ['senorSupremo', 1, 21.5, 42.5],
        ['guerreros', 10, 36, 45],
        ['skorpekh', 3, 26.5, 35],
        ['lokhustPesados', 3, 8, 48],
        ['acechanteTriarca', 1, 29, 50],
        ['enjambreEscarabeo', 3, 40, 34],
      ]),
    ],
  },
  {
    id: 'apretado',
    nombre: 'Combate apretado',
    desc: 'Cuerpo a cuerpo al centro con personajes adjuntos pegados a sus escuadras.',
    unidades: [
      ...propias([
        ['intercesorAsalto', 10, 22, 27],
        ['tenientePrimaris', 1, 25.8, 24.6],
        ['exterminadores', 5, 16.5, 31.5],
        ['capitanExterminador', 1, 14, 29.2],
        ['dreadnoughtBallistus', 1, 34, 16],
        ['erradicadores', 3, 9, 18],
      ]),
      ...enemigas([
        ['guerreros', 10, 23, 33.4],
        ['senorSupremo', 1, 26.9, 35.6],
        ['skorpekh', 3, 18.6, 36],
        ['pretorianos', 5, 28.3, 30.2],
        ['lokhustPesados', 3, 8, 46],
        ['acechanteTriarca', 1, 33, 44],
      ]),
    ],
  },
  {
    id: 'veinte',
    nombre: '20 unidades en mesa',
    desc: '10 por bando repartidas a lo ancho, para ver cuánto se ensucia el mapa.',
    unidades: [
      ...propias([
        ['intercesorAsalto', 10, 8, 14],
        ['intercesorAsalto', 10, 22, 16],
        ['tenientePrimaris', 1, 26, 12.5],
        ['erradicadores', 3, 35, 13],
        ['exterminadores', 5, 30, 22],
        ['capitanExterminador', 1, 33, 25],
        ['batidores', 5, 4, 25],
        ['dreadnoughtBallistus', 1, 14, 8],
        ['bibliotecario', 1, 11.5, 18.5],
        ['landSpeeder', 1, 40, 22],
      ]),
      ...enemigas([
        ['guerreros', 10, 10, 44],
        ['guerreros', 10, 30, 42],
        ['senorSupremo', 1, 26.5, 45],
        ['criptosiervos', 3, 18, 47],
        ['skorpekh', 3, 20, 37],
        ['plasmante', 1, 22.5, 38.5],
        ['lokhustPesados', 3, 5, 52],
        ['acechanteTriarca', 1, 36, 52],
        ['enjambreEscarabeo', 3, 40, 36],
        ['reanimadorCanoptico', 1, 14, 52],
      ]),
    ],
  },
  {
    id: 'sola',
    nombre: 'Miniatura sola en objetivo',
    desc: 'Dos personajes de 1 miniatura y un enemigo pegados al objetivo local.',
    unidades: [
      ...propias([
        ['tenientePrimaris', 1, 27.4, 13.4],
        ['bibliotecario', 1, 29.5, 11.8],
        ['batidores', 5, 34, 7],
      ]),
      ...enemigas([
        ['acechanteTriarca', 1, 25.2, 15.9],
        ['skorpekh', 3, 22, 19],
        ['guerreros', 10, 20, 44],
      ]),
    ],
  },
]
