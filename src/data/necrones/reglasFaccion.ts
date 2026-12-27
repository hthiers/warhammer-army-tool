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
      'Guerreros Necrones: pueden repetir los dados. Reanimador Canóptico a 3" o menos: +1D3.',
    ],
  },
  {
    id: 'comandanteEstrategico',
    nombre: 'Comandante estratégico',
    desc: 'Al inicio de la ronda de batalla, si una miniatura con esta habilidad es tu Señor de la Guerra, ganas 1PM.',
  },
]
