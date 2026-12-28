import type { Fase } from '../types/tablero'

// ─── Guía rápida ─────────────────────────────────────────────────────────────
//
// Lo esencial para no abrir el libro a mitad de partida. Resumen propio del reglamento
// básico; el texto largo está en rules/. Los números entre paréntesis son sus secciones.

export interface TemaGuia {
  id: string
  titulo: string
  /** Fase en que se abre solo. */
  fase?: Fase
  puntos: string[]
  tabla?: [string, string][]
}

export const GUIA_RAPIDA: TemaGuia[] = [
  {
    id: 'mando',
    titulo: 'Fase de mando',
    fase: 'mando',
    puntos: [
      'Ambos jugadores ganan 1 PM (08.02).',
      'Acobardamiento: tira por cada unidad tuya acobardada, o a mitad de efectivos o menos. 2D6, igual o mayor que su Liderazgo (01.07).',
      'Acobardada: no controla objetivos, no puede recibir estratagemas ni iniciar acciones.',
      'Mitad de efectivos: con una sola miniatura se mide en heridas; con más, en miniaturas.',
    ],
  },
  {
    id: 'movimiento',
    titulo: 'Fase de movimiento',
    fase: 'movimiento',
    puntos: [
      'Normal: hasta M". No puede terminar trabada (09.05).',
      'Avanzar: M + 1D6. Ese turno no carga, y solo dispara con armas de Asalto (09.06).',
      'Retroceder: si está trabada, hasta M". Ese turno no dispara ni carga (09.07).',
      'Huida desesperada: así retrocede una unidad acobardada, y cualquiera que lo prefiera. Atraviesa enemigos, con una tirada de riesgo por miniatura: con 1-2 sufre 1 herida mortal, o 3 si es monstruo o vehículo. Si no estaba acobardada, al terminar hace la tirada (09.07).',
      'Reservas: llegan desde la ronda 2, enteras a 6" o menos de un borde y a más de 8" de todo enemigo. En la ronda 2 no pueden llegar a la zona rival (20.04).',
      'Despliegue rápido: llega a cualquier punto a más de 8" de todo enemigo (24.09).',
      'La que llega no mueve más, pero puede disparar y cargar. Las que no han llegado al terminar la ronda 3 se pierden (20.03).',
      'Trabada: a 2" o menos en horizontal y 5" o menos en vertical de un enemigo (03.04).',
      'Coherencia: cada miniatura a 2" o menos de otra de su unidad, y a 9" o menos de todas (03.03).',
      'Se atraviesan miniaturas amigas, no enemigas.',
    ],
  },
  {
    id: 'disparo',
    titulo: 'Fase de disparo',
    fase: 'disparo',
    puntos: [
      'El blanco tiene que estar visible, al alcance y sin trabar (04.02).',
      'Cada arma puede tener un blanco distinto.',
      'Si estás trabada, solo disparan las Pistolas o A quemarropa, contra quien te traba (10.06).',
      'Monstruos y vehículos disparan aunque estén trabados, con -1 a impactar.',
      'Indirecta: puede atacar sin ver. El blanco tiene cobertura e impacta solo con 6, o con 4+ si no moviste y un aliado lo ve (10.07).',
    ],
  },
  {
    id: 'carga',
    titulo: 'Fase de carga',
    fase: 'carga',
    puntos: [
      'Necesita un enemigo a 12" o menos, no estar trabada y no haber avanzado ni retrocedido (11.02).',
      'Tira 2D6: es lo máximo que mueve.',
      'Tiene que terminar trabada con todos los blancos de la carga, y con nadie más (11.04).',
      'Si puede quedar a 1" o menos del blanco, tiene que hacerlo.',
      'La que carga combate primero ese turno.',
    ],
  },
  {
    id: 'combate',
    titulo: 'Fase de combate',
    fase: 'combate',
    puntos: [
      'Agruparse: antes de combatir, hasta 3" hacia el enemigo, para quedar trabada (12.03). Sirve si está trabada o cargó. Primero mueve quien tiene el turno.',
      'Orden: primero las que cargaron; después se alternan (12.04).',
      'Cada miniatura ataca con un arma de combate, a enemigos con los que está trabada.',
      'Combate a la carrera: si ya no está trabada, puede acercarse hasta 3" a un enemigo y atacar (12.06).',
      'Consolidar: después de los combates, hasta 3". Trabada, sigue hacia ese enemigo; si no, hacia uno a 3" o menos; y si no hay, hacia un objetivo a 3" o menos (12.08).',
      'Si al consolidar trabas a quien no ha combatido, esa unidad te responde enseguida.',
    ],
  },
  {
    id: 'ataque',
    titulo: 'Resolver un ataque',
    puntos: [
      '1. Impactar: 1D6 por ataque, igual o mayor que HP o HA. Un 1 siempre falla y un 6 es impacto crítico (05.01).',
      '2. Herir: compara la Fuerza con la Resistencia, según la tabla. Un 6 es herida crítica (05.02).',
      '3. Salvar: el defensor tira su Salvación y le resta el FP, o usa la Invulnerable, que ignora el FP. Un 1 siempre falla (05.03).',
      '4. Daño: cada ataque daña a una sola miniatura, y lo que sobra se pierde. Primero va la que ya está herida (05.04).',
      'Heridas mortales: no se salvan y van de a una, así que pasan a la siguiente miniatura (06.02).',
    ],
    tabla: [
      ['F es el doble de R o más', '2+'],
      ['F es mayor que R', '3+'],
      ['F es igual a R', '4+'],
      ['F es menor que R', '5+'],
      ['F es la mitad de R o menos', '6+'],
    ],
  },
  {
    id: 'terreno',
    titulo: 'Cobertura y visión',
    puntos: [
      'Cobertura: empeora en 1 la HP de quien te dispara (13.08).',
      'La tienes si todas tus miniaturas son infantería, bestias o enjambre en un área de terreno, o si el terreno impide verlas completas.',
      'Un área con terreno ligero o denso tapa la vista a través de ella, pero no a quien está dentro (13.10).',
      'Oculta: infantería, bestias o enjambre en un área con terreno denso, si no disparó este turno ni el anterior. Solo se ve a 15" o menos (13.09).',
    ],
  },
  {
    id: 'objetivos',
    titulo: 'Objetivos',
    fase: 'final',
    puntos: [
      'El objetivo es toda el área de terreno, no un punto (14.01).',
      'Cada bando suma el CO de sus miniaturas que están en el área: controla quien tiene más. Empatados, nadie (14.02).',
      'La app calcula cuántas están dentro según la ficha. Si en la mesa son otras, manda la mesa.',
      'Se revisa al final de cada fase y de cada turno.',
      'Asegurado: sigue siendo tuyo aunque te vayas, hasta que el rival tenga más CO ahí (14.03).',
    ],
  },
  {
    id: 'estratagemas',
    titulo: 'Usar estratagemas',
    puntos: [
      'La misma estratagema, una sola vez por fase (15.01).',
      'Una unidad solo puede recibir una estratagema por fase.',
      'Una unidad acobardada no puede recibirlas.',
    ],
  },
]

/** Habilidades de arma y básicas (24). `clave` reconoce cómo aparecen en las fichas. */
export const GLOSARIO: { clave: RegExp; nombre: string; texto: string }[] = [
  { clave: /^anti/i, nombre: 'Anti', texto: 'Contra ese tipo de unidad, herir con ese número o más es herida crítica.' },
  { clave: /^cazador/i, nombre: 'Cazador', texto: 'Ese perfil solo puede atacar al tipo de unidad que indica.' },
  { clave: /^asalto/i, nombre: 'Asalto', texto: 'Puede disparar aunque haya avanzado.' },
  { clave: /^área/i, nombre: 'Área', texto: '+1 dado (o +X) por cada 5 miniaturas del blanco.' },
  { clave: /^tajar/i, nombre: 'Tajar', texto: '+X dados por cada 5 miniaturas del blanco, si todos los ataques van a una sola unidad.' },
  { clave: /^(pistola|a quemarropa)/i, nombre: 'Pistola / A quemarropa', texto: 'Dispara estando trabada, contra quien la traba. Se usan estas o las demás armas, no ambas.' },
  { clave: /^heridas devastadoras/i, nombre: 'Heridas devastadoras', texto: 'Una herida crítica causa heridas mortales iguales al daño, sin salvación. Afecta a una sola miniatura.' },
  { clave: /^ataques adicionales/i, nombre: 'Ataques adicionales', texto: 'Ataca con esta arma además de otra.' },
  { clave: /^de riesgo/i, nombre: 'De riesgo', texto: 'Al terminar, tira 1D6 por arma: con 1-2 tu unidad sufre 1 herida mortal, o 3 si es monstruo o vehículo.' },
  { clave: /^pesada/i, nombre: 'Pesada', texto: '+1 a impactar si no está trabada, no se desplegó este turno y movió 3" o menos.' },
  { clave: /^ignora cobertura/i, nombre: 'Ignora cobertura', texto: 'El blanco no se beneficia de cobertura.' },
  { clave: /^indirecta/i, nombre: 'Indirecta', texto: 'Puede atacar blancos que no ve. Impacta solo con 6 en la mayoría de los casos.' },
  { clave: /^lanza/i, nombre: 'Lanza', texto: '+1 a herir si cargó este turno.' },
  { clave: /^impactos letales/i, nombre: 'Impactos letales', texto: 'Un impacto crítico hiere automáticamente.' },
  { clave: /^(fusión|melta)/i, nombre: 'Fusión', texto: '+X al daño a la mitad del alcance o menos.' },
  { clave: /^disparo único/i, nombre: 'Disparo único', texto: 'Una sola vez por batalla.' },
  { clave: /^precisión/i, nombre: 'Precisión', texto: 'Puedes asignar los ataques a un personaje visible de la unidad.' },
  { clave: /^psíquic/i, nombre: 'Psíquica', texto: 'Ignora los modificadores a impactar que quieras.' },
  { clave: /^fuego rápido/i, nombre: 'Fuego rápido', texto: '+X dados a la mitad del alcance o menos.' },
  { clave: /^golpes sostenidos/i, nombre: 'Golpes sostenidos', texto: 'Un impacto crítico causa X impactos adicionales.' },
  { clave: /^(ráfaga|torrente)/i, nombre: 'Ráfaga', texto: 'Impacta automáticamente.' },
  { clave: /^acoplada/i, nombre: 'Acoplada', texto: 'Puede repetir las tiradas para herir.' },
]
