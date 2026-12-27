import type { Unidad } from '../../types'

// Fichas de 11.ª, resumidas de wahapedia.ru/wh40k11ed/factions/necrons (2026-12-27).

export const UNIDADES: Unidad[] = [
  {
    id: 'guerreros',
    rolIA: 'linea',
    nombre: 'Guerreros Necrones',
    pts: 80,
    miniaturas: 10,
    color: '#1A6B3A',
    palabrasClave: ['Infantería', 'Línea de Batalla', 'Guerreros Necrones', 'Necrones'],
    stats: { MOV: '5"', RES: 4, HER: 1, SALV: '4+', INV: '-', LID: '7+', OC: 2 },
    distancia: [
      { nombre: 'Rifle gauss', rango: '24"', A: 1, HP: '4+', F: 4, FP: 0, D: 1, especial: 'Impactos Letales, Fuego Rápido 1' },
      { nombre: 'Segador gauss', rango: '12"', A: 2, HP: '4+', F: 4, FP: -1, D: 1, especial: 'Impactos Letales', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Arma cuerpo a cuerpo', A: 1, HA: '4+', F: 4, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Su número es legión',
        desc: 'Siempre que se activen los Protocolos de reanimación de esta unidad, puedes repetir los dados que dicen cuántas heridas reanima.',
      },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'descargaGauss', 'protocoloInmortal'],
  },
  {
    id: 'skorpekh',
    rolIA: 'asalto',
    nombre: 'Destructores Skorpekh',
    pts: 85,
    miniaturas: 3,
    color: '#4A9B5F',
    palabrasClave: ['Infantería', 'Culto Destructor', 'Skorpekh', 'Necrones'],
    stats: { MOV: '8"', RES: 6, HER: 3, SALV: '3+', INV: '-', LID: '7+', OC: 2 },
    distancia: [],
    combate: [
      { nombre: 'Armas de hiperfase Skorpekh', A: 4, HA: '3+', F: 7, FP: -2, D: 2 },
    ],
    habilidades: [
      {
        nombre: 'Embestida giratoria',
        desc: 'Los ataques de combate de esta unidad repiten las tiradas para impactar de 1. Si la unidad cargó este turno, puede repetir cualquier tirada para impactar.',
      },
      {
        nombre: 'Plasmacito (equipo)',
        desc: 'Una vez por batalla por cada Plasmacito, al elegir esta unidad para combatir: hasta el final de la fase sus armas de combate tienen Heridas Devastadoras.',
      },
    ],
    bonos: [
      { nombre: 'Embestida giratoria', modo: 'combate', repite: { impactar: 'unos' } },
      { nombre: 'Embestida giratoria', modo: 'combate', si: { cargo: true }, repite: { impactar: 'todo' } },
    ],
    estratagemasRelacionadas: ['cicleMuerte', 'golpeImplacable', 'protocoloInmortal'],
  },
  {
    id: 'plasmante',
    rolIA: 'disparo',
    nombre: 'Plasmante',
    pts: 60,
    color: '#6A2A8A',
    palabrasClave: ['Infantería', 'Personaje', 'Criptecnólogo', 'Plasmante', 'Necrones'],
    stats: { MOV: '5"', RES: 4, HER: 4, SALV: '4+', INV: '-', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Lanza plásmica', rango: '18"', A: 3, HP: '4+', F: 7, FP: -3, D: 2 },
    ],
    combate: [
      { nombre: 'Lanza plásmica', A: 2, HA: '4+', F: 7, FP: -3, D: 2 },
    ],
    habilidades: [
      {
        nombre: 'Portador de destrucción',
        desc: 'Mientras esta miniatura lidere una unidad, siempre que una miniatura de esa unidad realice un ataque a distancia, toda tirada para impactar exitosa de 5+ sin modificar causa un impacto crítico.',
      },
      {
        nombre: 'Relámpago viviente',
        desc: 'En tu fase de disparo, elige 1 unidad enemiga visible para esta miniatura y a 18" o menos de ella (salvo unidades con la habilidad Agente solitario que no formen parte de una unidad adjunta y estén a más de 12" de esta miniatura) y tira cuatro D6: esa unidad enemiga sufre 1 herida mortal por cada 4+.',
      },
    ],
    bonos: [
      { nombre: 'Portador de destrucción', modo: 'disparo', si: { lidera: true }, critico: 5 },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
    adjunta: {
      rol: 'Apoyo',
      unidades: ['Guerreros Necrones', 'Inmortales'],
    },
  },
  {
    id: 'criptosiervos',
    rolIA: 'soporte',
    nombre: 'Criptosiervos',
    pts: 60,
    miniaturas: 2,
    color: '#2A8A6A',
    palabrasClave: ['Infantería', 'Criptosiervos', 'Necrones'],
    stats: { MOV: '5"', RES: 4, HER: 3, SALV: '3+', INV: '-', LID: '8+', OC: 1 },
    distancia: [
      { nombre: 'Ojo escudriñador', rango: '6"', A: 2, HP: '4+', F: 5, FP: -1, D: 1 },
    ],
    combate: [
      { nombre: 'Miembros guadaña', A: 4, HA: '4+', F: 5, FP: -1, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Creación vinculada',
        desc: 'Mientras esta unidad se encuentre en la misma unidad que una miniatura Criptecnólogo, esa miniatura Criptecnólogo tiene la habilidad No hay dolor 4+.',
      },
      {
        nombre: 'Vigor sistemático',
        desc: 'Siempre que una miniatura de esta unidad sea eliminada por un ataque de combate, si esa miniatura no ha combatido en esta fase, tira 1D6: con 2+, no la retires del juego. La miniatura puede combatir después de que la unidad atacante termine sus ataques, y después es retirada.',
      },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal', 'guardiaInviolable'],
    adjunta: {
      rol: 'Séquito',
      unidades: ['Guerreros Necrones', 'Inmortales'],
    },
  },
  {
    id: 'pretorianos',
    rolIA: 'asalto',
    nombre: 'Pretorianos de la Triarca',
    pts: 80,
    miniaturas: 5,
    color: '#4A7A5A',
    palabrasClave: ['Infantería', 'Volar', 'Triarca', 'Pretorianos de la Triarca', 'Necrones'],
    stats: { MOV: '10"', RES: 5, HER: 2, SALV: '3+', INV: '-', LID: '7+', OC: 1 },
    distancia: [
      { nombre: 'Vara del pacto', rango: '12"', A: 1, HP: '3+', F: 5, FP: -2, D: 2 },
      { nombre: 'Lanzapartículas', rango: '12"', A: 3, HP: '3+', F: 5, FP: 0, D: 1, especial: 'Heridas Devastadoras, Pistola', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Vara del pacto', A: 3, HA: '3+', F: 5, FP: -2, D: 2 },
      { nombre: 'Cuchilla de vacío', A: 4, HA: '3+', F: 5, FP: -2, D: 1, opcional: true, esAlternativa: true },
    ],
    habilidades: [
      {
        nombre: 'Despliegue rápido',
        desc: 'Puede empezar en reservas y desplegarse en el campo de batalla más tarde, según esa regla básica.',
      },
      {
        nombre: 'Combatientes implacables',
        desc: 'Puedes repetir las tiradas de carga de esta unidad, y puede declarar una carga en un turno en el que haya retrocedido.',
      },
    ],
    permisos: { cargarTrasRetroceder: true },
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
  },
  {
    id: 'reanimadorCanoptico',
    rolIA: 'soporte',
    nombre: 'Reanimador Canóptico',
    pts: 75,
    color: '#2A7A5A',
    palabrasClave: ['Vehículo', 'Bípode', 'Canóptico', 'Reanimador', 'Necrones'],
    stats: { MOV: '8"', RES: 6, HER: 6, SALV: '3+', INV: '-', LID: '8+', OC: 3 },
    distancia: [
      { nombre: 'Rayos atomizadores (2)', rango: '12"', A: 6, HP: '4+', F: 6, FP: -2, D: 1 },
    ],
    combate: [
      { nombre: 'Garras de reanimador', A: 4, HA: '4+', F: 5, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'No hay dolor 4+',
        desc: 'Cada vez que esta unidad vaya a perder una herida, tira 1D6: con un 4+, no la pierde.',
      },
      {
        nombre: 'Rayo de reanimación de nanoescarabajos (Aura)',
        desc: 'Mientras una unidad Necrones amiga esté a 3" o menos de esta miniatura, siempre que se activen sus Protocolos de reanimación reanima 1D3 heridas adicionales.',
      },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
  },
  {
    id: 'lokhustPesados',
    rolIA: 'disparo',
    nombre: 'Destructores Lokhust Pesados',
    pts: 50,
    color: '#1A6B3A',
    palabrasClave: ['Montada', 'Volar', 'Culto Destructor', 'Destructores Lokhust Pesados', 'Necrones'],
    stats: { MOV: '8"', RES: 6, HER: 4, SALV: '3+', INV: '-', LID: '7+', OC: 2 },
    distancia: [
      { nombre: 'Destructor gauss', rango: '48"', A: 1, HP: '3+', F: 14, FP: -4, D: 6, especial: 'Pesada, Impactos Letales' },
      { nombre: 'Exterminador emítico', rango: '36"', A: 6, HP: '3+', F: 6, FP: -1, D: 1, especial: 'Fuego Rápido 6, Golpes Sostenidos 1, Pesada', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Arma cuerpo a cuerpo', A: 2, HA: '3+', F: 4, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Optimizados para la matanza',
        desc: 'Con el exterminador emítico, repite las tiradas para herir de 1 contra unidades que no sean Monstruo ni Vehículo. Con el destructor gauss, repite las tiradas para herir de 1 contra Monstruos y Vehículos.',
      },
    ],
    bonos: [
      { nombre: 'Optimizados para la matanza', arma: /^Exterminador/, si: { blanco: 'chico' }, repite: { herir: 'unos' } },
      { nombre: 'Optimizados para la matanza', arma: /^Destructor/, si: { blanco: 'grande' }, repite: { herir: 'unos' } },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
  },
  {
    id: 'enjambreEscarabeo',
    rolIA: 'soporte',
    nombre: 'Enjambres Canópticos Escarabeo',
    pts: 40,
    miniaturas: 3,
    color: '#3A7A3A',
    palabrasClave: ['Enjambre', 'Volar', 'Canóptico', 'Enjambres escarabeo', 'Necrones'],
    stats: { MOV: '10"', RES: 2, HER: 4, SALV: '6+', INV: '-', LID: '8+', OC: 0 },
    distancia: [],
    combate: [
      { nombre: 'Mandíbulas devoradoras', A: 6, HA: '5+', F: 2, FP: 0, D: 1, especial: 'Impactos Letales' },
    ],
    habilidades: [
      {
        nombre: 'Autodestrucción',
        desc: 'Al inicio de la fase de combate, si esta unidad está trabada, puedes elegir una de sus miniaturas y eliminarla. Si lo haces, elige 1 unidad enemiga trabada con esa miniatura y tira 1D6, sumando 1 si es un Vehículo. Con 2-5 sufre 1D3 heridas mortales; con 6+, 3 heridas mortales.',
      },
      {
        nombre: 'Enjambre',
        desc: 'Las unidades enemigas trabadas con esta unidad restan 1 al Control de Objetivo de sus miniaturas (mínimo 1). Mientras esta unidad esté a 6" o menos de una miniatura Criptecnólogo amiga, el Control de Objetivo de sus miniaturas es 1.',
      },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
  },
  {
    id: 'senorSupremo',
    rolIA: 'mando',
    nombre: 'Señor Supremo',
    pts: 90,
    color: '#7A5A20',
    palabrasClave: ['Infantería', 'Personaje', 'Noble', 'Señor supremo', 'Necrones'],
    stats: { MOV: '5"', RES: 5, HER: 6, SALV: '2+', INV: '4+', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Báculo de luz', rango: '18"', A: 3, HP: '2+', F: 5, FP: -2, D: 1, opcional: true },
      { nombre: 'Flecha de taquiones', rango: '72"', A: 1, HP: '2+', F: 16, FP: -5, D: '1D6+2', especial: 'Disparo Único' },
    ],
    combate: [
      { nombre: 'Arma de Señor Supremo', A: 4, HA: '2+', F: 8, FP: -3, D: 2, especial: 'Heridas Devastadoras' },
      { nombre: 'Báculo de luz', A: 4, HA: '2+', F: 5, FP: -2, D: 1, opcional: true, esAlternativa: true },
      { nombre: 'Guadaña de vacío', A: 3, HA: '3+', F: 12, FP: -3, D: 3, especial: 'Heridas Devastadoras', opcional: true, esAlternativa: true },
    ],
    habilidades: [
      {
        nombre: 'Líder táctico',
        desc: 'Una vez por ronda de batalla y ejército, cuando elijas esta unidad como blanco de una estratagema básica, cuesta 1PM menos.',
      },
      {
        nombre: 'Resistencia implacable',
        desc: 'Siempre que se asigne un ataque a esta miniatura, resta 1 al atributo Daño de ese ataque.',
      },
      {
        nombre: 'Orbe de resurrección (equipo)',
        desc: 'Una vez por batalla, al final de cualquier fase, esta unidad activa sus Protocolos de reanimación y reanima 1D6 heridas en lugar de 1D3. Solo una unidad puede resucitar por turno. Se lleva en lugar de la flecha de taquiones.',
      },
      {
        nombre: 'Comandante estratégico',
        desc: 'Al inicio de cada ronda de batalla, si esta miniatura es tu Señor de la Guerra, ganas 1PM.',
      },
    ],
    restaDano: 1,
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
    adjunta: {
      rol: 'Líder',
      unidades: ['Guerreros Necrones', 'Inmortales', 'Necroguardia'],
    },
  },
  {
    id: 'acechanteTriarca',
    rolIA: 'mando',
    nombre: 'Acechante de la Triarca',
    pts: 110,
    color: '#3A6A7A',
    palabrasClave: ['Vehículo', 'Bípode', 'Triarca', 'Acechante de la Triarca', 'Necrones'],
    stats: { MOV: '8"', RES: 8, HER: 12, SALV: '3+', INV: '4+', LID: '7+', OC: 4 },
    distancia: [
      { nombre: 'Rayo de calor – disperso', rango: '12"', A: '2D6', HP: 'N/A', F: 5, FP: -1, D: 1, especial: 'Ignora Cobertura, Ráfaga' },
      { nombre: 'Rayo de calor – enfocado', rango: '18"', A: 2, HP: '3+', F: 9, FP: -4, D: '1D6', especial: 'Fusión 4', esAlternativa: true },
      { nombre: 'Conjunto de cañones gauss pesados', rango: '24"', A: 6, HP: '3+', F: 8, FP: -2, D: 2, especial: 'Impactos Letales', opcional: true },
      { nombre: 'Despedazador de partículas', rango: '18"', A: '1D6+6', HP: '2+', F: 7, FP: 0, D: 1, especial: 'Área, Heridas Devastadoras', opcional: true },
    ],
    combate: [
      { nombre: 'Extremidades de Acechante', A: 4, HA: '3+', F: 7, FP: -1, D: 3 },
    ],
    habilidades: [
      {
        nombre: 'Final violento 1D3',
        desc: 'Habilidad básica de vehículo.',
      },
      {
        nombre: 'Exploradores 8"',
        desc: 'Antes de la primera ronda puede hacer un movimiento de hasta 8", según esa regla básica.',
      },
      {
        nombre: 'Sistema de puntería',
        desc: 'En tu fase de disparo, después de resolver los ataques de esta miniatura, elige 1 unidad enemiga impactada por ellos: no puede beneficiarse de cobertura hasta el final de la fase.',
      },
    ],
    estratagemasRelacionadas: ['reanudacionMejorada', 'protocoloInmortal'],
  },
  {
    id: 'guardiaReal',
    rolIA: 'mando',
    nombre: 'Guardia Real',
    pts: 50,
    color: '#8B6914',
    palabrasClave: ['Infantería', 'Personaje', 'Guardia Real', 'Necrones'],
    stats: { MOV: '5"', RES: 5, HER: 4, SALV: '3+', INV: '-', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Bláster gauss reliquia', rango: '24"', A: 2, HP: '3+', F: 5, FP: -1, D: 2, especial: 'Impactos Letales, Fuego Rápido 2' },
    ],
    combate: [
      { nombre: 'Arma cuerpo a cuerpo', A: 4, HA: '3+', F: 5, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Estrategia adaptable',
        desc: 'La unidad de esta miniatura puede disparar y declarar una carga en un turno en el que haya retrocedido.',
      },
      {
        nombre: 'Lógica engramática',
        desc: 'Una vez por batalla, al inicio de cualquier fase, elige una unidad Necrones amiga acobardada a 12" o menos de esta miniatura: deja de estar acobardada.',
      },
    ],
    permisos: { dispararTrasRetroceder: true, cargarTrasRetroceder: true },
    estratagemasRelacionadas: ['guardiaInviolable', 'protocoloInmortal', 'descargaGauss'],
    adjunta: {
      rol: 'Líder',
      unidades: ['Guerreros Necrones', 'Inmortales'],
    },
  },
]
