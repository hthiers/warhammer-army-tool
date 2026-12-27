import type { ReglaFaccion } from '../../types'

export const REGLAS_FACCION: ReglaFaccion[] = [
  {
    id: 'protocolosReanimacion',
    nombre: 'Protocolos de Reanimación',
    desc: 'Al final de tu fase de mando, cada unidad Necrones amiga con esta habilidad que esté en el campo de batalla activa sus Protocolos de reanimación: reanima 1D3 heridas.',
    efectos: [
      'Se activa al final de tu fase de mando, no en la del rival.',
      'Las heridas se aplican de a una: primero curan a la miniatura herida.',
      'Si no queda ninguna herida, devuelven una miniatura eliminada con 1 herida, y las siguientes la siguen curando.',
      'La unidad nunca supera sus efectivos iniciales, y una unidad destruida no se reanima.',
      'Guerreros Necrones: 1D6, o 1D3+3 en un objetivo que controlen. Reanimador Canóptico a 12" o menos: +1D3.',
    ],
  },
  {
    id: 'metalVivo',
    nombre: 'Metal Vivo',
    desc: 'Al inicio de cada uno de tus turnos, cada unidad con esta habilidad recupera 1 herida perdida.',
    efectos: [
      'Recuperación pasiva de 1 herida al inicio de tu turno, sin tiradas.',
      'Se aplica solo a unidades con la palabra clave Metal Vivo — principalmente Vehículos y Monstruos Necrones.',
    ],
  },
]
