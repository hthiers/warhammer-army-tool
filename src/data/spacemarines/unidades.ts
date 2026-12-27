import type { Unidad } from '../../types'

// Fichas del códice de 11.ª, resumidas de wahapedia.ru/wh40k11ed/factions/space-marines
// (2026-12-27) y contrastadas con wh-rules.ru. La de Erradicadores (con rifles de fusión)
// sale de wh-rules.ru: Wahapedia todavía muestra la anterior.

export const UNIDADES: Unidad[] = [
  {
    id: 'capitanExterminador',
    rolIA: 'mando',
    nombre: 'Capitán con Armadura Exterminador',
    pts: 90,
    color: '#4A6FA5',
    palabrasClave: ['Infantería', 'Personaje', 'Capitán', 'Exterminador', 'Imperium', 'Adeptus Astartes'],
    stats: { MOV: '5"', RES: 6, HER: 6, SALV: '2+', INV: '4+', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Bólter tormenta', rango: '24"', A: 2, HP: '2+', F: 5, FP: -1, D: 1, especial: 'Fuego Rápido 2' },
      { nombre: 'Combiarma — Infernus', rango: '12"', A: 3, HP: 'N/A', F: 4, FP: 0, D: 1, especial: 'Área 1, Ráfaga', opcional: true, esAlternativa: true },
      { nombre: 'Combiarma — Purgatus', rango: '24"', A: 2, HP: '2+', F: 7, FP: -2, D: 2, opcional: true, esAlternativa: true },
      { nombre: 'Combiarma — Damnatus', rango: '12"', A: 1, HP: '2+', F: 9, FP: -3, D: '1D3+2', especial: 'Fusión 2', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Arma reliquia', A: 6, HA: '2+', F: 6, FP: -2, D: 2 },
      { nombre: 'Puño reliquia', A: 5, HA: '2+', F: 8, FP: -2, D: 2, opcional: true },
    ],
    habilidades: [
      {
        nombre: 'Visión estratégica',
        desc: 'En tu fase de mando, puedes elegir una doctrina de combate: está activa para esta unidad hasta el inicio de tu próxima fase de mando. No gasta la elección de tu ejército.',
      },
      {
        nombre: 'Valor imparable',
        desc: 'Puedes repetir las tiradas de carga de esta unidad.',
      },
      {
        nombre: 'Estratega transhumano',
        desc: 'Al inicio de cada ronda de batalla, si esta miniatura es tu Señor de la Guerra, ganas 1PM.',
      },
      {
        nombre: 'Despliegue rápido',
        desc: 'Puede empezar en reservas y desplegarse en el campo de batalla más tarde, según esa regla básica.',
      },
    ],
    estratagemasRelacionadas: ['transhuman', 'honrarCapitulo', 'armaduraDesden'],
    adjunta: {
      rol: 'Líder',
      unidades: [
        'Caballeros del Ala de Muerte',
        'Escuadra de Exterminadores',
        'Escuadra de Exterminadores de Asalto',
        'Escuadra de Exterminadores del Ala de Muerte',
        'Escuadra de Exterminadores Vigías',
        'Exterminadores de la Guardia del Lobo',
      ],
    },
  },
  {
    id: 'tenientePrimaris',
    rolIA: 'mando',
    nombre: 'Teniente Primaris',
    pts: 50,
    color: '#3A5F8A',
    palabrasClave: ['Infantería', 'Personaje', 'Explosivos', 'Imperium', 'Tacticus', 'Adeptus Astartes'],
    stats: { MOV: '6"', RES: 5, HER: 4, SALV: '3+', INV: '-', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Pistola bólter', rango: '12"', A: 1, HP: '2+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Bólter artesanal', rango: '24"', A: 2, HP: '2+', F: 5, FP: -1, D: 2 },
      { nombre: 'Pistola bólter pesada', rango: '18"', A: 1, HP: '2+', F: 5, FP: -1, D: 1, especial: 'A quemarropa', opcional: true },
      { nombre: 'Pistola de plasma — estándar', rango: '12"', A: 1, HP: '2+', F: 7, FP: -2, D: 1, especial: 'A quemarropa', opcional: true },
      { nombre: 'Pistola de plasma — sobrecarga', rango: '12"', A: 1, HP: '2+', F: 8, FP: -3, D: 2, especial: 'De Riesgo, A quemarropa', opcional: true, esAlternativa: true },
      { nombre: 'Pistola neovolkite', rango: '12"', A: 1, HP: '2+', F: 5, FP: 0, D: 2, especial: 'Heridas Devastadoras, A quemarropa', opcional: true },
    ],
    combate: [
      { nombre: 'Puños de ceramita', A: 5, HA: '2+', F: 5, FP: 0, D: 1 },
      { nombre: 'Arma de energía artesanal', A: 5, HA: '2+', F: 6, FP: -2, D: 2, opcional: true },
      { nombre: 'Puño de energía', A: 4, HA: '2+', F: 8, FP: -2, D: 2, opcional: true },
    ],
    habilidades: [
      {
        nombre: 'Comandante de semicompañía',
        desc: 'Una vez por turno, cuando una unidad Capitán amiga use Visión estratégica, la doctrina elegida también está activa para esta unidad hasta el inicio de tu próxima fase de mando.',
      },
      {
        nombre: 'Precisión táctica',
        desc: 'Los ataques de esta unidad tienen Impactos Letales, salvo contra Monstruos y Vehículos.',
      },
      {
        nombre: 'Escudo de Tormenta (equipo)',
        desc: 'Esta miniatura tiene salvación invulnerable de 4+.',
      },
    ],
    bonos: [
      { nombre: 'Precisión táctica', si: { blanco: 'chico' }, letales: true },
    ],
    estratagemasRelacionadas: ['transhuman', 'honrarCapitulo', 'armaduraDesden'],
    adjunta: {
      rol: 'Apoyo',
      unidades: [
        'Camaradas del Círculo Interior',
        'Comando Decimus',
        'Comando Fortis',
        'Escuadra de Cruzados',
        'Escuadra de Desolación',
        'Escuadra de Hermanos de Armas',
        'Escuadra de Intercesores',
        'Escuadra de Intercesores de Asalto',
        'Escuadra de Revientainfiernos',
        'Escuadra de Veteranos de Ferreaguardia',
        'Escuadra de Veteranos de Retaguardia',
        'Escuadra Infernus',
        'Héroes de la Compañía',
        'Veteranos Vigías',
      ],
    },
  },
  {
    id: 'intercesorAsalto',
    rolIA: 'linea',
    nombre: 'Escuadra de Intercesores de Asalto',
    pts: 80,
    miniaturas: 5,
    color: '#2E6DA4',
    palabrasClave: ['Infantería', 'Línea de Batalla', 'Explosivos', 'Imperium', 'Tacticus', 'Adeptus Astartes'],
    stats: { MOV: '6"', RES: 5, HER: 2, SALV: '3+', INV: '-', LID: '6+', OC: 2 },
    distancia: [
      { nombre: 'Pistola bólter pesada', rango: '18"', A: 1, HP: '3+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Pistola de plasma — estándar', rango: '12"', A: 1, HP: '3+', F: 7, FP: -2, D: 1, especial: 'A quemarropa', opcional: true },
      { nombre: 'Pistola de plasma — sobrecarga', rango: '12"', A: 1, HP: '3+', F: 8, FP: -3, D: 2, especial: 'De Riesgo, A quemarropa', opcional: true, esAlternativa: true },
      { nombre: 'Pistola lanzallamas', rango: '9"', A: 3, HP: 'N/A', F: 4, FP: 0, D: 1, especial: 'A quemarropa, Ráfaga', opcional: true },
    ],
    combate: [
      { nombre: 'Espada sierra', A: 4, HA: '3+', F: 5, FP: -1, D: 1 },
      { nombre: 'Arma de energía', A: 4, HA: '3+', F: 5, FP: -2, D: 1, opcional: true },
      { nombre: 'Martillo de Trueno', A: 3, HA: '4+', F: 8, FP: -2, D: 3, especial: 'Heridas Devastadoras', opcional: true },
      { nombre: 'Puño de energía', A: 3, HA: '3+', F: 8, FP: -2, D: 2, opcional: true },
    ],
    habilidades: [
      {
        nombre: 'Intercesión selectiva',
        desc: 'Si esta unidad hizo un movimiento de carga este turno, sus ataques de combate tienen +1 a la Fuerza y mejoran en 1 el FP.',
      },
    ],
    bonos: [
      { nombre: 'Intercesión selectiva', modo: 'combate', si: { cargo: true }, F: 1, FP: 1 },
    ],
    estratagemasRelacionadas: ['transhuman', 'honrarCapitulo', 'armaduraDesden'],
  },
  {
    id: 'erradicadores',
    rolIA: 'disparo',
    nombre: 'Escuadra de Erradicadores',
    pts: 110,
    miniaturas: 3,
    color: '#1A5C8A',
    palabrasClave: ['Infantería', 'Explosivos', 'Imperium', 'Gravis', 'Adeptus Astartes'],
    stats: { MOV: '5"', RES: 6, HER: 3, SALV: '3+', INV: '-', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Rifle de fusión — estándar', rango: '18"', A: 1, HP: '3+', F: 10, FP: -3, D: '1D3+2', especial: 'Fusión 2' },
      { nombre: 'Rifle de fusión — cazador', rango: '18"', A: 1, HP: '2+', F: 12, FP: -3, D: '1D3+2', especial: 'Fusión 2, Cazador: Monstruo/Vehículo', opcional: true, esAlternativa: true },
      { nombre: 'Pistola bólter', rango: '12"', A: 1, HP: '3+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Cañón de fusión — estándar', rango: '18"', A: 2, HP: '3+', F: 10, FP: -3, D: '1D3+2', especial: 'Fusión 3', opcional: true },
      { nombre: 'Cañón de fusión — cazador', rango: '18"', A: 2, HP: '2+', F: 12, FP: -3, D: '1D3+2', especial: 'Fusión 3, Cazador: Monstruo/Vehículo', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Puños de ceramita', A: 3, HA: '3+', F: 5, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Destrucción total',
        desc: 'Los ataques a distancia de esta unidad pueden repetir las tiradas de daño.',
      },
    ],
    bonos: [
      { nombre: 'Destrucción total', modo: 'disparo', repite: { dano: true } },
    ],
    estratagemasRelacionadas: ['transhuman', 'armaduraDesden'],
  },
  {
    id: 'exterminadores',
    rolIA: 'asalto',
    nombre: 'Escuadra de Exterminadores',
    pts: 190,
    miniaturas: 5,
    color: '#2A4A7A',
    palabrasClave: ['Infantería', 'Imperium', 'Exterminador', 'Adeptus Astartes'],
    stats: { MOV: '5"', RES: 6, HER: 3, SALV: '2+', INV: '4+', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Bólter tormenta', rango: '24"', A: 2, HP: '3+', F: 5, FP: -1, D: 1, especial: 'Fuego Rápido 2' },
      { nombre: 'Cañón de asalto', rango: '24"', A: 6, HP: '3+', F: 6, FP: -2, D: 1, especial: 'Golpes Sostenidos 1', opcional: true },
      { nombre: 'Lanzallamas pesado', rango: '12"', A: 3, HP: 'N/A', F: 5, FP: -1, D: 1, especial: 'Área 2, Ráfaga', opcional: true },
      { nombre: 'Lanzamisiles Ciclón — frag', rango: '36"', A: 8, HP: '3+', F: 4, FP: -1, D: 1, especial: 'Área 2', opcional: true },
      { nombre: 'Lanzamisiles Ciclón — perforante', rango: '36"', A: 2, HP: '3+', F: 10, FP: -2, D: '1D3+3', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Puño de energía', A: 3, HA: '3+', F: 8, FP: -2, D: 2 },
      { nombre: 'Arma de energía', A: 5, HA: '3+', F: 5, FP: -2, D: 1, opcional: true },
      { nombre: 'Puño sierra — estándar', A: 2, HA: '4+', F: 8, FP: -2, D: 2, opcional: true },
      { nombre: 'Puño sierra — cazador', A: 3, HA: '3+', F: 12, FP: -2, D: 3, especial: 'Cazador: Monstruo/Vehículo', opcional: true, esAlternativa: true },
    ],
    habilidades: [
      {
        nombre: 'Baliza de teletransporte',
        desc: 'Una vez por batalla. Al inicio de la batalla puedes poner una ficha de baliza en el campo. Cuando uses Inserción rápida con esta unidad, puedes gastarla para pagar 1PM menos: la unidad se despliega a 3" o menos de la baliza y a más de 8" de toda unidad enemiga. Si una unidad enemiga termina un movimiento a 1" o menos de la baliza, retírala.',
      },
      {
        nombre: 'Furia de la 1.ª Compañía',
        desc: 'Los ataques de esta unidad mejoran en 1 el FP contra unidades a 9" o menos de ella.',
      },
      {
        nombre: 'Despliegue rápido',
        desc: 'Puede empezar en reservas y desplegarse en el campo de batalla más tarde, según esa regla básica.',
      },
    ],
    bonos: [
      { nombre: 'Furia de la 1.ª Compañía', si: { hasta: 9 }, FP: 1 },
    ],
    estratagemasRelacionadas: ['transhuman', 'honrarCapitulo', 'armaduraDesden'],
  },
  {
    id: 'quadInvader',
    rolIA: 'disparo',
    nombre: 'Quad Invader',
    pts: 65,
    color: '#4A7A5A',
    palabrasClave: ['Montada', 'Vehículo', 'Imperium', 'Adeptus Astartes'],
    stats: { MOV: '10"', RES: 6, HER: 8, SALV: '3+', INV: '-', LID: '6+', OC: 2 },
    distancia: [
      { nombre: 'Cañón gatling de campaña', rango: '24"', A: 8, HP: '3+', F: 5, FP: -1, D: 1, especial: 'Heridas Devastadoras (no Monstruo/Vehículo)' },
      { nombre: 'Cañón de fusión', rango: '18"', A: 2, HP: '3+', F: 10, FP: -3, D: '1D3+2', especial: 'Fusión 3', opcional: true },
      { nombre: 'Pistola bólter', rango: '12"', A: 1, HP: '3+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Rifle bólter doble', rango: '24"', A: 2, HP: '3+', F: 5, FP: -1, D: 1, especial: 'Acoplada, Asalto, Fuego Rápido 2' },
    ],
    combate: [
      { nombre: 'Impacto blindado', A: 4, HA: '3+', F: 5, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Reconocimiento agresivo',
        desc: 'En tu fase de disparo, los ataques a distancia de esta unidad tienen +1 a herir contra una unidad enemiga que no tenga otras unidades enemigas a 6" o menos.',
      },
    ],
    bonos: [
      { nombre: 'Reconocimiento agresivo', modo: 'disparo', si: { aislado: 6 }, herir: 1 },
    ],
    estratagemasRelacionadas: ['transhuman', 'armaduraDesden'],
  },
  {
    id: 'batidores',
    rolIA: 'asalto',
    nombre: 'Escuadra de Batidores',
    pts: 90,
    miniaturas: 3,
    color: '#3A7A5A',
    palabrasClave: ['Montada', 'Explosivos', 'Imperium', 'Escuadra de Batidores', 'Adeptus Astartes'],
    stats: { MOV: '12"', RES: 6, HER: 4, SALV: '3+', INV: '-', LID: '6+', OC: 2 },
    distancia: [
      { nombre: 'Pistola bólter pesada', rango: '18"', A: 1, HP: '3+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Rifle bólter doble', rango: '24"', A: 2, HP: '3+', F: 5, FP: -1, D: 1, especial: 'Acoplada, Asalto, Fuego Rápido 2' },
      { nombre: 'Pistola de plasma — estándar', rango: '12"', A: 1, HP: '3+', F: 7, FP: -2, D: 1, especial: 'A quemarropa', opcional: true },
      { nombre: 'Pistola de plasma — sobrecarga', rango: '12"', A: 1, HP: '3+', F: 8, FP: -3, D: 2, especial: 'De Riesgo, A quemarropa', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Espada sierra', A: 4, HA: '3+', F: 5, FP: -1, D: 1 },
      { nombre: 'Arma de energía', A: 3, HA: '3+', F: 5, FP: -2, D: 1, opcional: true },
      { nombre: 'Martillo de Trueno', A: 3, HA: '4+', F: 8, FP: -2, D: 3, especial: 'Heridas Devastadoras', opcional: true },
    ],
    habilidades: [
      {
        nombre: 'Asalto a toda velocidad',
        desc: 'Si esta unidad hizo un movimiento de carga este turno, sus Martillos de Trueno tienen +1 a impactar y Golpes Sostenidos 1, y sus demás armas de combate tienen +1 al Daño y Golpes Sostenidos 1.',
      },
    ],
    bonos: [
      { nombre: 'Asalto a toda velocidad', modo: 'combate', arma: /^Martillo/, si: { cargo: true }, impactar: 1, sostenidos: 1 },
      { nombre: 'Asalto a toda velocidad', modo: 'combate', arma: /^(?!Martillo)/, si: { cargo: true }, D: 1, sostenidos: 1 },
    ],
    estratagemasRelacionadas: ['transhuman', 'armaduraDesden'],
  },
  {
    id: 'dreadnoughtBallistus',
    rolIA: 'disparo',
    nombre: 'Dreadnought Ballistus',
    pts: 150,
    color: '#2A4A6A',
    palabrasClave: ['Vehículo', 'Bípode', 'Dreadnought', 'Imperium', 'Dreadnought Ballistus', 'Adeptus Astartes'],
    stats: { MOV: '8"', RES: 10, HER: 12, SALV: '2+', INV: '-', LID: '6+', OC: 4 },
    distancia: [
      { nombre: 'Bólteres tormenta', rango: '24"', A: 4, HP: '3+', F: 5, FP: -1, D: 1, especial: 'Fuego Rápido 4' },
      { nombre: 'Cañón láser Ballistus', rango: '48"', A: 2, HP: '3+', F: 12, FP: -3, D: '1D3+3' },
      { nombre: 'Lanzamisiles Ballistus – frag', rango: '48"', A: '1D6+6', HP: '3+', F: 5, FP: -1, D: 1, especial: 'Área 2' },
      { nombre: 'Lanzamisiles Ballistus – perforante', rango: '48"', A: 2, HP: '3+', F: 10, FP: -2, D: '1D3+3', esAlternativa: true },
    ],
    combate: [
      { nombre: 'Pies blindados', A: 5, HA: '3+', F: 7, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Final violento 1D3',
        desc: 'Habilidad básica de vehículo.',
      },
      {
        nombre: 'Ataque Ballistus',
        desc: 'Los ataques a distancia de esta unidad contra unidades enemigas a 24" o menos tienen Golpes Sostenidos 1.',
      },
      {
        nombre: 'Daño: 1-4 Heridas restantes',
        desc: 'Mientras le queden 4 heridas o menos, sus ataques restan 1 a la tirada para impactar.',
      },
    ],
    bonos: [
      { nombre: 'Ataque Ballistus', modo: 'disparo', si: { hasta: 24 }, sostenidos: 1 },
      { nombre: 'Dañado', si: { heridas: 4 }, impactar: -1 },
    ],
    estratagemasRelacionadas: ['transhuman', 'armaduraDesden'],
  },
  {
    id: 'firestrike',
    rolIA: 'disparo',
    nombre: 'Servotorretas Firestrike',
    pts: 80,
    color: '#7A3A2A',
    palabrasClave: ['Artillería', 'Vehículo', 'Imperium', 'Adeptus Astartes'],
    stats: { MOV: '5"', RES: 6, HER: 6, SALV: '2+', INV: '-', LID: '6+', OC: 2 },
    distancia: [
      { nombre: 'Espolón láser doble', rango: '36"', A: 2, HP: '2+', F: 10, FP: -3, D: '1D3+3', especial: 'Acoplada' },
      { nombre: 'Cañón automático Firestrike doble', rango: '48"', A: 4, HP: '2+', F: 9, FP: -1, D: 3, especial: 'Acoplada, Fuego Rápido 2', opcional: true },
    ],
    combate: [
      { nombre: 'Mole flotante', A: 3, HA: '3+', F: 5, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Protocolos de centinela',
        desc: 'Una vez por fase, puedes elegir esta unidad para Disparos preventivos aunque ya hayas usado esa estratagema en la fase, y ese uso no impide otros. Al resolverla, sus ataques impactan con 4+ sin modificar.',
      },
    ],
    estratagemasRelacionadas: ['transhuman', 'armaduraDesden'],
  },
  {
    id: 'bibliotecario',
    rolIA: 'mando',
    nombre: 'Bibliotecario',
    pts: 75,
    activo: false,
    color: '#1B4B8A',
    palabrasClave: ['Infantería', 'Personaje', 'Explosivos', 'Psíquico', 'Imperium', 'Tacticus', 'Adeptus Astartes'],
    stats: { MOV: '6"', RES: 5, HER: 4, SALV: '3+', INV: '-', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Pistola bólter', rango: '12"', A: 1, HP: '3+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Castigo — proyectil brujo', rango: '24"', A: '1D6', HP: '3+', F: 6, FP: -1, D: 2, especial: 'Psíquica', esAlternativa: true },
      { nombre: 'Castigo — proyectil brujo enfocado', rango: '24"', A: '1D3+3', HP: '3+', F: 6, FP: -2, D: 2, especial: 'Heridas Devastadoras, De Riesgo, Psíquica', esAlternativa: true },
    ],
    combate: [
      { nombre: 'Arma de fuerza', A: 4, HA: '3+', F: 6, FP: -2, D: 2, especial: 'Psíquica' },
    ],
    habilidades: [
      {
        nombre: 'Velo del tiempo (psíquica)',
        desc: 'Cuando esta unidad vaya a avanzar, si no está acobardada, puedes tirar 1D6: con un 1 queda acobardada. Luego puedes cambiar la tirada de avance por un 6.',
      },
      {
        nombre: 'Cúpula de fuerza (psíquica)',
        desc: 'En tu fase de movimiento, si esta unidad no está acobardada, puedes tirar 1D6: con un 1 queda acobardada. La unidad tiene salvación invulnerable de 4+ hasta el inicio de tu próximo turno.',
      },
      {
        nombre: 'Capucha psíquica',
        desc: 'Esta unidad tiene Ignorar Heridas 4+ contra ataques psíquicos.',
      },
    ],
    estratagemasRelacionadas: ['transhuman', 'honrarCapitulo', 'armaduraDesden'],
    adjunta: {
      rol: 'Líder',
      unidades: [
        'Camaradas del Círculo Interior',
        'Comando Decimus',
        'Comando Fortis',
        'Escuadra de Desolación',
        'Escuadra de Intercesores',
        'Escuadra de Intercesores de Asalto',
        'Escuadra de Revientainfiernos',
        'Escuadra de Veteranos de Retaguardia',
        'Escuadra Infernus',
        'Veteranos Vigías',
      ],
    },
  },
  {
    id: 'veteranosVanguardia',
    rolIA: 'asalto',
    nombre: 'Escuadra de Veteranos de Vanguardia',
    pts: 100,
    miniaturas: 5,
    activo: false,
    color: '#8A5A2A',
    palabrasClave: ['Infantería', 'Explosivos', 'Mochila de Propulsión', 'Vuelo', 'Tacticus', 'Imperium', 'Adeptus Astartes'],
    stats: { MOV: '12"', RES: 5, HER: 2, SALV: '3+', INV: '-', LID: '6+', OC: 1 },
    distancia: [
      { nombre: 'Pistola bólter pesada', rango: '18"', A: 1, HP: '3+', F: 5, FP: -1, D: 1, especial: 'A quemarropa' },
      { nombre: 'Pistola de plasma — estándar', rango: '12"', A: 1, HP: '3+', F: 7, FP: -2, D: 1, especial: 'A quemarropa', opcional: true },
      { nombre: 'Pistola de plasma — sobrecarga', rango: '12"', A: 1, HP: '3+', F: 8, FP: -3, D: 2, especial: 'De Riesgo, A quemarropa', opcional: true, esAlternativa: true },
    ],
    combate: [
      { nombre: 'Arma de energía artesanal', A: 3, HA: '3+', F: 5, FP: -2, D: 2 },
      { nombre: 'Hoja reliquia', A: 3, HA: '3+', F: 6, FP: -2, D: 2, especial: 'Tajar 1, Impactos Letales (no Monstruo/Vehículo)', opcional: true },
      { nombre: 'Puño de energía', A: 3, HA: '3+', F: 8, FP: -2, D: 2, opcional: true },
      { nombre: 'Martillo de Trueno', A: 3, HA: '4+', F: 8, FP: -2, D: 3, especial: 'Heridas Devastadoras', opcional: true },
    ],
    habilidades: [
      {
        nombre: 'Asalto de vanguardia',
        desc: 'Si esta unidad hizo un movimiento de carga este turno, sus ataques de combate tienen +1 Ataque.',
      },
      {
        nombre: 'Escudo de combate (equipo)',
        desc: 'La miniatura que lo lleve en lugar de su pistola tiene salvación invulnerable de 5+.',
      },
      {
        nombre: 'Despliegue rápido',
        desc: 'Puede empezar en reservas y desplegarse en el campo de batalla más tarde, según esa regla básica.',
      },
    ],
    bonos: [
      { nombre: 'Asalto de vanguardia', modo: 'combate', si: { cargo: true }, A: 1 },
    ],
    estratagemasRelacionadas: ['transhuman', 'honrarCapitulo', 'armaduraDesden'],
  },
  {
    id: 'landSpeeder',
    rolIA: 'disparo',
    nombre: 'Land Speeder',
    pts: 115,
    activo: false,
    color: '#8A2A2A',
    palabrasClave: ['Vehículo', 'Vuelo', 'Speeder', 'Imperium', 'Adeptus Astartes'],
    stats: { MOV: '14"', RES: 8, HER: 9, SALV: '3+', INV: '-', LID: '6+', OC: 3 },
    distancia: [
      { nombre: 'Cañón de fusión', rango: '18"', A: 2, HP: '3+', F: 10, FP: -3, D: '1D3+2', especial: 'Fusión 3' },
      { nombre: 'Cañón gatling de campaña', rango: '24"', A: 8, HP: '3+', F: 5, FP: -1, D: 1, especial: 'Heridas Devastadoras (no Monstruo/Vehículo)' },
      { nombre: 'Pirocañón', rango: '12"', A: 4, HP: 'N/A', F: 6, FP: -1, D: 1, especial: 'Área 2, Ráfaga', opcional: true },
      { nombre: 'Lanzamisiles Tormenta Furiosa', rango: '48"', A: 1, HP: '3+', F: 10, FP: -3, D: '1D3+3' },
    ],
    combate: [
      { nombre: 'Impacto blindado', A: 3, HA: '4+', F: 6, FP: 0, D: 1 },
    ],
    habilidades: [
      {
        nombre: 'Pasada de purga',
        desc: 'En tu fase de disparo, después de que esta unidad haya disparado, puede hacer un movimiento normal de hasta 1D6". Si lo hace, no puede declarar cargas hasta el final del turno.',
      },
      {
        nombre: 'Despliegue rápido',
        desc: 'Puede empezar en reservas y desplegarse en el campo de batalla más tarde, según esa regla básica.',
      },
    ],
    estratagemasRelacionadas: ['transhuman', 'armaduraDesden'],
  },
]
