# Rediseño de la UI para jugar en tablet contra la IA — Plan

> Estado: etapa 0 cerrada (2026-12-14) con P1–P3. Etapas 1–3 replanteadas el
> 2026-12-14: la app nueva reemplaza a la actual en vez de parcharla. Sigue la etapa 1.
> Creado: 2026-12-01
>
> Complementa a `design/plan-implementacion.md`, que describe el motor (geometría,
> informe, Táctico). Este plan no toca ese núcleo: cambia la capa de UI, el modelo
> de estado de la partida y la forma en que juega el oponente.

## Objetivo

Un jugador en la mesa, con una tablet, juega contra la IA pensando **solo en sus
unidades**. La app conduce la partida: dice qué toca, ejecuta el turno enemigo acción
por acción y resuelve sus tiradas. Más adelante, la misma app corre **escenarios PvE**
que se agregan como datos.

**La app es solo para jugar contra la IA.** Al abrirla vas directo a preparar o
continuar una partida. No hay pestañas de Ejército ni de Partida: fichas, estratagemas,
reglas y dados se usan desde el tablero, cuando hacen falta. Las partidas entre dos
personas no son objetivo por ahora (decidido el 2026-12-14).

## Diagnóstico (resumen de la revisión)

| # | Problema | Consecuencia en la mesa |
|---|---|---|
| 1 | El Táctico funciona por copiar/pegar entre apps | ~20 cambios de app por partida; en iPad, Safari puede descartar la pestaña y el plan se pierde (vive solo en el estado de `TacticoPanel`) |
| 2 | La IA no resuelve sus ataques, ni juega mando y combate, ni reacciona en tu turno | El jugador sigue "pensando" por el enemigo |
| 3 | Cuatro estados de partida separados (`EstadoTablero`, `PartidaTracker`, disposición, selección de ejército) | Ronda y PV se desincronizan; la lista de Ejército no llega al tablero |
| 4 | Navegación por pestañas y no por flujo (Ejército/Partida → 6 subpestañas → 4 modales) | Nada indica qué toca ahora |
| 5 | Mapa poco apto para tablet | Ver detalle abajo |
| 6 | No es PWA, no funciona sin conexión, no hay Wake Lock, usa `confirm()` y depende de `:hover` | Falla justo donde se juega |

Detalle del punto 5:

- `.mesa` usa `aspect-ratio: 60 / 44`, pero el `viewBox` es `0 0 44 60`. El mapa usa cerca
  de la mitad del ancho disponible (`Tablero2D.module.css:58`).
- La vista no se gira según tu lado. Si eres atacante, tus unidades quedan arriba.
- Los botones son chicos (contadores de 26px, letras de 11px). Las fichas solo muestran
  un número, sin nombre.
- No hay zoom, deshacer, ni "fantasma" de la posición anterior al arrastrar.
- El editor de terreno (exportar a TypeScript, simetrizar) está en la UI del jugador.

**Lo que se conserva sin cambios:** `src/engine/` (geometría, informe, heridas),
`ia/validarPlan.ts`, `ia/corpus.ts`, `ia/prompts.ts`, `rules/` y `src/data/`.

---

## Etapa 0 — Prototipos visuales para validar

**Por qué va primero.** Las decisiones de las etapas 1–6 dependen de cómo se siente la
app en la mesa real: la orientación de la tablet, el tamaño de las fichas, si el panel
va abajo o al costado, cuántos toques tolera un turno enemigo. Equivocarse ahí después
de construir el modelo de estado cuesta mucho. Un prototipo cuesta poco y se tira.

### Formato

Los prototipos son **pantallas React dentro del mismo repo**, en `src/prototipos/`, que
se abren con `?proto=<nombre>`.

- Usan **datos falsos fijos**: una partida congelada en ronda 2 con ~6 unidades por bando.
  No tienen lógica real ni persistencia.
- Pueden reutilizar los componentes SVG del tablero cuando convenga, pero **no los
  modifican**.
- Se prueban en la tablet real con `npm run dev -- --host`, entrando desde la tablet a la
  IP local del computador.
- Al terminar la etapa se borran. Solo quedan las decisiones, en este documento.

Así se prueba en la pantalla, la mano y la distancia reales, que es lo que se quiere
validar. Un mockup estático en el computador no sirve para eso.

Las pruebas las haces tú a mano. No se agregan frameworks de testing.

Disponibles hoy (`npm run dev`):

- `?proto`: índice de prototipos.
- `?proto=calibracion`: calibración de tamaño físico.
- `?proto=mapa`: P1. El botón ⚙ abre los controles del prototipo: variante, estilo de
  ficha, situación, rol, rejilla, zona tocable, panel, imán, ajuste fino, marco y
  métricas de escala.

### Prototipos

Cada uno responde preguntas concretas. Las preguntas son las que deben quedar
contestadas antes de pasar a la etapa 1.

**P1 · Mapa en modo juego**
Mapa a pantalla completa visto desde tu lado. Fichas con iniciales y color por bando,
zoom y paneo con dos dedos, y una barra de fase mínima.

Variantes a comparar (ver "Cuánto mapa cabe" más abajo):
- tablet vertical con panel inferior, tablet horizontal con panel lateral, y tablet
  horizontal con el mapa girado;
- ficha con iniciales, frente a ficha con número de miniaturas más nombre al seleccionar.

Preguntas:
- ¿Qué orientación es cómoda con la tablet apoyada en el borde de la mesa?
- ¿Se puede tocar una ficha de 1 miniatura al primer intento sin hacer zoom?
- ¿Se lee el mapa a distancia de brazo (~60 cm)?

Agregado durante la validación (ver "Técnicas para el mapa" y las decisiones):
- imán al mover y ajuste fino al soltar, porque soltar el dedo en la distancia justa
  no era fácil;
- ícono por tipo de unidad, detalle según el zoom, marca de personaje y leyenda, para
  identificar las fichas;
- botón de pantalla completa.

**P2 · Mi turno, guiado por fase**
La barra de fase muestra "Movimiento · faltan 3". Tocas una unidad y aparecen sus
acciones (mover, avanzar, quedarse). Al arrastrar se ve el fantasma de la posición
anterior, el anillo de movimiento y las pulgadas recorridas. Hay un botón de deshacer.

Preguntas:
- ¿Las acciones van en una hoja inferior, en un menú radial junto a la ficha, o en un
  panel lateral?
- ¿Sirve el contador de unidades pendientes, o molesta?
- ¿Basta deshacer la última acción, o hace falta un historial?

**P3 · Turno enemigo, acción por acción**
Una tarjeta grande por acción ("Guerreros Necrones avanzan hacia el objetivo central")
con una flecha y la posición de destino en el mapa. Botones "Hecho" y "No cabe, lo
ajusto". Si la acción necesita dado, se tira en la misma tarjeta.

Preguntas:
- ¿Se entiende cada acción sin leer la justificación?
- ¿Cuánto tarda un turno de movimiento de 6 unidades? Meta: menos de 3 minutos.
- ¿La tarjeta tapa demasiado mapa?

**P4 · Resolución de ataques enemigos**
"Inmortales disparan a tus Intercesores": la app tira impactos y heridas y te pide
solo tus salvaciones. Se comparan dos modos: la app tira todo, o tú tiras los dados
físicos e ingresas los resultados.

Preguntas:
- ¿Prefieres dados digitales para el enemigo y físicos para ti?
- ¿Qué parte de la secuencia de ataque necesitas ver, y cuál solo el resultado?

**P5 · Preparar partida (asistente)**
Pasos: escenario → tu lista (sale de lo marcado en Ejército) → fuerza enemiga → mapa
→ despliegue.

Preguntas:
- ¿Cuántos pasos tolera antes de cansar?
- ¿El despliegue enemigo lo hace la IA, o lo pones tú?

**P6 · Consulta en plena partida**
Panel que se abre encima del mapa con la ficha de la unidad seleccionada, sus
estratagemas y la búsqueda de reglas. Se cierra sin perder el contexto.

Preguntas:
- ¿Panel lateral, hoja inferior o pantalla completa?
- ¿Qué se consulta de verdad durante una partida? Ese contenido decide qué se muestra
  primero.

**P7 · Escenario PvE**
Pantalla de presentación del escenario (objetivo, condiciones de victoria) y un evento
de ronda ("Ronda 3: llegan refuerzos por el borde norte") con las fichas nuevas
apareciendo en el mapa.

Preguntas:
- ¿Cómo debe aparecer un evento para no perderlo y que no interrumpa de más?
- ¿Qué tiene que mostrar la presentación para que el escenario se entienda sin leer
  reglas aparte?

### Cómo se valida

1. Una sesión en la mesa real por prototipo, o agrupados. Se juega una situación
   concreta, no se mira la pantalla.
2. Por cada pregunta se anota la decisión tomada en la sección **Decisiones de la
   etapa 0**, al final de este documento.
3. Si un prototipo no convence, se itera una vez. Si tampoco convence, se replantea esa
   parte antes de construir.

### Criterio de salida

La etapa 0 termina cuando están decididos:

- la orientación y la distribución de la pantalla de juego;
- el patrón de acciones sobre una unidad (hoja, menú radial o panel);
- cómo se presenta el turno enemigo;
- el modo de dados para los ataques enemigos;
- los pasos del asistente de preparación;
- dónde vive la consulta de reglas y fichas.

**Cierre (2026-12-14).** La etapa 0 se cierra con P1–P3: el objetivo era validar el
diseño base del mapa 2D (fichas, gestos, tu movimiento y el del enemigo), y eso quedó
cubierto. Los cuatro prototipos restantes casi no tocan el mapa y se resuelven cuando
se construyan sus pantallas, con el mapa real debajo:

- P4 (dados de ataques enemigos) y P6 (consulta en plena partida): etapa 3.
- P5 (asistente de preparación): etapa 2, Inicio y Preparar.
- P7 (eventos PvE): etapa 6.

Sus preguntas siguen vigentes y se responden en esas etapas.

### Tablet del juego (2026-12-26)

**Samsung Galaxy Tab A7 Lite**: 8,7", 1340 × 800 (179 ppi). Reemplaza a la Fire HD 8 y a
la referencia de 10". Se estima en unos 601 × 1007 px CSS, por confirmar en la tablet: el
mismo ancho que la Fire y más alto. La app la reconoce por la proporción de su pantalla y
calcula su densidad (`src/mapa/dispositivos.ts`). Lo que sigue queda como registro.

### Entorno de prueba mientras no hay tablet

El dispositivo objetivo es una **tablet de 10"**, todavía sin modelo definido. Se toma
como referencia **800 × 1280 px CSS (≈150 px por pulgada física)**, que es lo típico en
Android de 10". Un iPad de 10,9" (820 × 1180) queda dentro del mismo margen.

Mientras no llegue, cada dispositivo prueba una cosa distinta:

| Dispositivo | Qué valida | Qué NO valida |
|---|---|---|
| MacBook M1 · Chrome DevTools, modo dispositivo personalizado de 800 × 1280 con toque emulado | Distribución, proporción del mapa, flujo | Tamaño físico, precisión del dedo |
| MacBook M1 · página de calibración `?proto=calibracion` | Tamaño físico aproximado | Toque |
| Celular | Precisión del dedo sobre fichas y botones, que son medidas físicas | La distribución, porque la pantalla es mucho más chica |

**Calibración.** La pantalla del MacBook muestra los px CSS más grandes que una tablet
(~128 frente a ~150 px por pulgada). La página de calibración dibuja un rectángulo del
tamaño de una tarjeta bancaria (85,6 × 54 mm) a la densidad de la tablet. Se ajusta el
zoom de Chrome (⌘ −, alrededor de 85–90 %) hasta que la tarjeta real calce con el
rectángulo. Con eso el Mac muestra todo a su tamaño físico en la tablet.

**Hallazgo con la Fire HD 8 (2026-12-07).** Se confirmó el devicePixelRatio de 1,33
(~142 px CSS por pulgada). Las barras de Silk y de Android dejan la ventana en
602 × 777 de un total de 601 × 962: se pierde ~20 % del alto. Con el panel fijo, el
mapa vertical baja a ~8,5 px por pulgada. En Firefox 143 la ventana queda en 600 × 832
(se pierde ~14 %), con el mismo devicePixelRatio. Por eso la pantalla completa (etapa 5,
PWA) deja de ser un detalle y pasa a ser requisito, y el panel fijo se compara con
uno flotante en P1.

**Emulador de Android Studio (2026-12-10).** Con Android 16 en el Mac M1, Chrome deja
trozos de pantalla sin repintar: franjas blancas, fondos de botones cortados en
diagonal e íconos que desaparecen. Cambiar el renderer de OpenGL ES lo empeoró. Son
fallas del puente gráfico del emulador, no de la app: en la Fire no aparecen. No se usa
para validar lo visual.

Cuando llegue la tablet se repite P1 y P3 en ella. Son los dos prototipos donde el
tamaño y el toque deciden.

### Técnicas para el mapa

**Medidas en unidades físicas.** Los mínimos se fijan en milímetros y se convierten a
px CSS con la densidad de referencia:

- Zona tocable: ≥ 9 mm (~54 px CSS en la tablet de referencia).
- Texto sobre el mapa: legible a ~60 cm, ≥ 14 px CSS.

**Cuánto mapa cabe.** La mesa mide 44 × 60". Con la tablet de referencia:

| Tablet | Mapa | Escala | Lectura |
|---|---|---|---|
| Vertical | Vertical, tu borde abajo | ~18 px/pulgada | Llena la pantalla y coincide con cómo estás sentado |
| Horizontal | Vertical | ~12 px/pulgada | Fichas chicas; sobra espacio lateral para un panel |
| Horizontal | Girado 90°, tu borde a la izquierda | ~16 px/pulgada | Buena escala, pero la orientación no coincide con la mesa |

**Decidido en P1: tablet vertical**, con tu borde abajo. Las variantes horizontales
quedan solo en el prototipo.

**Cámara única.** Hay una sola transformación de mundo (pulgadas) a pantalla, que
combina tres cosas: el giro según tu lado, el zoom y el paneo. Los eventos de toque
pasan por la inversa. Así girar la vista o hacer zoom no toca la lógica, que sigue en
pulgadas.

**Capas.** El mapa se dibuja en capas, de abajo hacia arriba:
1. Terreno, zonas y objetivos: estático y con poco contraste.
2. Ayudas: anillos de movimiento, reglas y fantasmas.
3. Fichas: colores saturados.
4. Etiquetas.

La interfaz (barras, hojas, botones) va en HTML fuera del SVG, con tamaño fijo.

**Etiquetas a tamaño constante.** Nombres, distancias e iconos no escalan con el zoom
del mapa: siempre miden lo mismo en pantalla. Hoy están en pulgadas (`font-size: 1.3px`)
y se vuelven ilegibles al alejar.

**Zona tocable más grande que la ficha.** Cada ficha tiene un círculo invisible de al
menos 9 mm de diámetro, aunque se dibuje más chica. Si dos zonas se pisan, gana el
centro más cercano. En un grupo apretado (un personaje adjunto) se abre un selector.

**Doble codificación del bando.** El bando no se distingue solo por color: también por
forma. Tus fichas son círculos y las enemigas, cuadrados redondeados. Funciona con
daltonismo y con reflejos en la pantalla.

**Identificación de fichas.**
- **Ícono por tipo de unidad**, deducido de las palabras clave de la ficha de datos:
  infantería, línea de batalla, vehículo, bípode, artillería, montada, enjambre,
  monstruo. Son trazos SVG propios, sin glifos Unicode (la Fire no los tiene todos) ni
  iconografía oficial.
- **Detalle según el zoom:** con la mesa completa, solo el ícono; desde 16 px por
  pulgada, las iniciales bajo la ficha; desde 30 px por pulgada, el nombre corto.
- **Iniciales desambiguadas:** se ignoran palabras como "Escuadra", y si dos tipos de
  unidad coinciden se agrega una letra (Ex / Er).
- **Personajes:** borde dorado y una estrella chica sobre el borde de la ficha. El
  dorado queda reservado para ellos; la selección usa el color del texto.
- **Leyenda:** lista por bando con ícono, iniciales, nombre y miniaturas. Tocar una fila
  selecciona la ficha y la hace destellar.
- El estilo de ficha (ícono, iniciales, número o nombre) sigue abierto como opción.

**Mostrar solo lo necesario.**
- La rejilla aparece solo al arrastrar.
- Las distancias, solo para la unidad seleccionada, junto al blanco y debajo de las
  fichas. Si una etiqueta choca con otra o con una ficha, se aleja por la línea; si no
  encuentra espacio, se omite y queda en el panel.
- El anillo de movimiento cambia de color si el arrastre lo excede.

**Arrastre sin taparse con el dedo.** Mientras arrastras, la ficha se dibuja un poco
por encima del punto de contacto. Queda a la vista el fantasma de la posición de
origen, con una línea y las pulgadas recorridas.

**Precisión del movimiento.** Con ~10–13 px por pulgada en la Fire, una pulgada mide
menos que la yema del dedo. Basta con media pulgada de precisión.
- **Imán:** el recorrido avanza de ½" en ½", con lo que se llega exacto al borde del
  anillo de movimiento. Cerca de 1" de un enemigo, la ficha se pega al borde del rango
  de enfrentamiento, que se dibuja punteado.
- **Ajuste fino al soltar:** el movimiento queda pendiente, con una barra arriba del
  mapa: ✕ · −½" · recorrido · +½" · ✓. Volver a arrastrar la misma ficha conserva el
  origen. Tocar o arrastrar otra cosa confirma.
- Se descartó el zoom automático al arrastrar: mueve el mapa bajo el dedo y en la Fire
  costaría fluidez.

**Mapa de gestos.** Se define antes de construir y no se cambia:

| Gesto | Acción |
|---|---|
| Toque sobre una ficha | Seleccionar |
| Arrastre sobre una ficha | Mover |
| Dos dedos | Zoom y paneo |
| Doble toque en vacío | Encuadrar la mesa completa |
| Un dedo en vacío | Deseleccionar, sin paneo, para no mover la cámara por accidente |

**Situaciones de prueba fijas.** Los prototipos cargan estas mismas situaciones cada
vez, para comparar variantes:
- un combate cuerpo a cuerpo apretado con personajes adjuntos;
- 20 unidades en mesa;
- una unidad de 1 miniatura junto a un objetivo.

**Rendimiento del arrastre.** Durante el arrastre solo se mueve la ficha, con
`requestAnimationFrame`. El estado de la partida se actualiza al soltar. Hoy cada
`pointermove` reescribe el estado completo y recalcula el mapa.

---

## La app actual mientras tanto

La interfaz actual (Ejército/Partida, subpestañas, modales de dados, árbitro y panel de
la IA) no se sigue parchando: se reemplaza. Mientras la nueva no cubra lo que se usa,
la actual queda en `?clasico`, sin cambios, para no perder nada que funcione hoy. Se
borra al terminar la etapa 3.

Lo que la etapa 1 original pedía sobre la app actual se resuelve así:

| Antes (etapa 1 original) | Ahora |
|---|---|
| Proporción del mapa según la mesa y tu borde abajo | Hecho en `src/components/Tablero/vista.ts` y `MedidasMesa`; lo reusa el mapa nuevo |
| Botones ≥44 px y letra de controles ≥14 px | Norma de la UI nueva desde el inicio |
| Fichas como en P1 | Vienen con `MapaJuego`, que pasa del prototipo a la app |
| Pantalla completa | Botón en Jugar, como en P1 |
| Guardar el estado del Táctico | Parte del modelo `Partida` (etapa 1) |
| Editor de terreno a `?editor` | Queda en `?clasico`; se separa solo si se sigue usando |
| `confirm()` → diálogo propio | La UI nueva usa su propio diálogo desde el inicio |

## Etapa 1 — Modelo único de `Partida`

Un solo objeto con `useReducer`, persistencia versionada e historial para deshacer.
Es nuevo y no reemplaza a los estados actuales: esos siguen sirviendo a `?clasico`
hasta que se borre.

- **Preparación:** misión o escenario, medidas de la mesa, tu lista, fuerza enemiga,
  mapa y despliegue.
- **Juego:** ronda, fase, turno, PV/PM, unidades en mesa, estado de cada unidad en la
  fase (como en P2), bitácora.
- **Oponente:** el plan en curso y en qué acción va, para que cerrar la app a mitad del
  turno enemigo no lo pierda.
- **Listas guardadas:** tus listas de ejército, aparte de la partida, para reusarlas.

**Hecho cuando:** una partida se guarda y se recupera tal cual tras cerrar la app, y
deshacer revierte la última acción.

**Avance (2026-12-14):** modelo en `src/partida/` (tipos, reducer con historial de 20
pasos, guardado versionado en `wh40k-partida` y `wh40k-listas`). El primer turno de
cada ronda es un dato de la misión y ambos bandos ganan 1 PM en cada fase de mando
(rules/03). La app abre en Inicio (`src/juego/`), con diálogo propio en vez de
`confirm()`; la interfaz anterior quedó en `?clasico`. Preparar tiene sus cuatro pasos
navegables, aún sin contenido.

## Etapa 2 — Inicio y Preparar

La app abre en **Inicio**: «Continuar partida» (si hay una guardada) y «Nueva partida».
Nueva partida lleva al asistente **Preparar** (las preguntas de P5 se responden aquí):

1. **Tu ejército:** facción, destacamento y lista. Eliges una lista guardada o armas
   una nueva marcando unidades; queda guardada para la próxima. Reemplaza a la pestaña
   Ejército.
2. **El enemigo:** facción y fuerza de la IA.
3. **Misión:** misión o escenario, que trae las medidas de la mesa y el layout.
4. **Despliegue:** terreno y zonas del layout; despliegas tus unidades en el mapa. El
   despliegue enemigo lo propone la IA.

Al terminar, entra directo a Jugar. `MapaJuego` sale de `src/prototipos/` y pasa a ser
el mapa de la app.

**Hecho cuando:** abres la app, preparas una partida y llegas al tablero con ambos
ejércitos desplegados, sin pasar por la interfaz actual.

**Avance (2026-12-15):** los cuatro pasos funcionan.
- Tu ejército / El enemigo: listas guardadas (elegir, editar, borrar) o lista nueva
  con facción, destacamentos (DP según puntos) y unidades con contador.
- Misión: disposiciones de ambos bandos con sus primarias, diseño de mesa, rol y
  quién empieza. Cada cambio se fija al tiro. Si el layout no tiene terreno cargado,
  usa zonas de 12" y objetivos genéricos, y lo avisa.
- Despliegue: ambos ejércitos aparecen en sus zonas sin superponerse; arrastras las
  tuyas (arrastre libre, sin anillo ni imán) y avisa si alguna quedó fuera.
- `MapaJuego`, `fichas`, `camara` y `dispositivos` pasaron de `src/prototipos/` a
  `src/mapa/`. Jugar tiene una base: barra de ronda/turno/fase, deshacer, siguiente
  fase y mover tus fichas en tu fase de movimiento.

**Ubicaciones sugeridas (2026-12-26):** `src/partida/sugerencia.ts` ubica un ejército
según el rol de cada unidad (`rolIA`), con objetivos, línea de visión, cobertura,
alcance, unidades adjuntas, disposición de la fuerza y quién empieza. Es un algoritmo
local, no un LLM. La IA lo usa al entrar al paso y con «Ubicar unidades de la IA»; tú, con
«Ubicar mis unidades». Ambos se pueden deshacer. No mira las unidades del rival. Tocar una ficha explica su posición. En la
etapa 4, el puntaje puede reusarse para mover, y un LLM elegir la intención general.
Aún no cubre reservas, Infiltradores ni Despliegue rápido.

Pendiente: el mapa nuevo aún usa 44 × 60 fijo en su cámara; hay que pasarle
`MedidasMesa` y la vista de `src/components/Tablero/vista.ts` cuando exista una misión
de otro tamaño.

### Base de datos (2026-12-26)

Decisión: SQLite desde ahora, pensando en jugar con amigos, coop contra la IA y campañas.
- `servidor/`: `bd.ts` (esquema y migraciones), `api.ts` y `plugin.ts`, que la monta en el
  mismo `npm run dev` y `preview`. El archivo es `datos/warhammer.db`, fuera de git.
- El dispositivo juega con su copia local y sincroniza (`src/partida/sincronizacion.ts`);
  sin conexión, lo pendiente se sube después. Gana la versión más reciente.
- Inicio muestra todas las partidas guardadas; empezar una nueva ya no pierde la anterior.

Lo que falta, cuando toque:
- **Campañas:** tabla propia, con partidas que apuntan a su campaña, historia y avances.
- **Amigos y coop:** usuarios, y dueños de listas y partidas. El modelo de hoy tiene un
  solo jugador (`propio`) contra `oponente`. Dos personas en la misma partida a la vez
  necesitan compartir acciones en vivo, no «gana la más reciente».
- **Publicarla fuera de casa:** un servidor propio y cuentas. Hoy la API no pide clave:
  sirve solo para la red de la casa.

## Etapa 3 — Modo Jugar

Construye las pantallas validadas en P1–P3 sobre el modelo de la etapa 1. P4 y P6 no
se prototiparon aparte: sus preguntas (modo de dados, dónde vive la consulta) se
responden aquí, probando sobre la pantalla real.

- barra de fase que dice qué toca y cuántas unidades faltan;
- acciones contextuales al tocar una unidad propia (radial de P2);
- turno enemigo acción por acción, con flecha y destino en el mapa (P3). Mientras no
  exista el motor de la etapa 4, el plan sale del Táctico actual por copiar/pegar,
  guardado en la partida;
- resolución de ataques enemigos según el modo de dados elegido;
- reacciones del enemigo en tu turno (salvaciones, estratagemas defensivas);
- **Consultar** encima del mapa: ficha de la unidad, estratagemas, reglas y árbitro;
- dados dentro de cada acción, más unos dados sueltos en el menú para el caso raro.

**Avance (2026-12-26):** tu turno guiado, en las seis fases.
- `src/partida/fases.ts` decide qué unidad tiene algo que hacer y explica por qué no.
- Acobardamiento, avanzar, retroceder y cargar con dado en la app o físico; heridas a
  mano desde el panel; marcador de PV y PM; leyenda y pantalla completa.
- El imán deja la ficha fuera de la zona de amenaza (2"); en P1 usaba 1", que no es la
  regla de 11.ª.
- Ataques (`src/engine/ataque.ts`, `src/juego/PanelAtaque.tsx`): Disparar o Combatir
  bloquea el mapa hasta elegir blanco y cerrar el ataque. Dados físicos, en la app o solo
  anotar heridas; la IA tira sus salvaciones. El ataque abierto vive en `juego.ataque`.
- El equipo no está en las fichas: se eligen las miniaturas por arma y se recuerda.
- No se aplican solas las habilidades de unidad, las estratagemas ni [PRECISIÓN]. La
  cobertura por visión parcial la marca el jugador.
- Turno de la IA (`src/partida/oponente.ts`): se adelantó el motor local de la etapa 4 en
  vez de copiar y pegar desde el Táctico. Directivas D6 de `src/data/ia/necrones.ts`, una
  acción a la vez según la mesa, sin red. Tarjeta y flecha de P3 («Hecho», «No cabe»,
  «¿Por qué?»). La IA tira sus ataques; el jugador, sus salvaciones.
- Combate alternado (12.04) en los dos turnos: la IA también devuelve golpes en el tuyo.
- La IA usa el equipo de serie de cada ficha y solo carga con unidades de asalto. Sus PV
  se suman a mano.
- Reanimación y ocho estratagemas de la IA (`src/partida/estratagemasIA.ts`), con sus PM y
  los límites de 15.01. En el turno del jugador reacciona después de un disparo, al
  terminar el movimiento y en combate. El texto de los Protocolos de reanimación no está
  en los PDF de `docs/`: se tomó de Wahapedia (11.ª edición).
- Consultar (`src/juego/Consultar.tsx`, P6): encima del mapa, sin cerrar un ataque
  abierto. Ficha de cualquier unidad, tus estratagemas, guía rápida
  (`src/data/guiaRapida.ts`) y registro.
- Usar una estratagema tuya descuenta PM y la recuerda en los ataques de esa unidad. El
  efecto lo aplica el jugador; contra un ataque de la IA puede marcar -1 a impactar, -1 a
  herir o FP 1 peor antes de que tire.
- El registro (`src/partida/registro.ts`) anota solo lo que hacen ambos bandos. El motor
  local no lo lee: decide con la mesa. Es la memoria para el comandante LLM de la etapa 4.
- Doctrinas de Combate de los Marines (Wahapedia, 11.ª): se elige en la fase de mando.
  `src/partida/permisos.ts` reúne las reglas que dejan disparar o cargar tras avanzar o
  retroceder, para los dos bandos.
- Fichas de Marines y Necrones según Wahapedia 11.ª (2026-12-27), en `src/data/*/unidades.ts`.
  `bonos` guarda lo que cada habilidad cambia en los ataques y la app lo suma sola. La
  de Erradicadores sale de wh-rules.ru, la segunda fuente. Los destacamentos
  siguen siendo los de `docs/`; Escudo del Emperador y Fuerza de Recuperación todavía nombran
  «Juramento y órdenes».
- Unidades adjuntas (`src/engine/adjuntas.ts`): líder, apoyo y séquito van dentro de la ficha
  de su unidad y comparten perfil, armas, control y habilidades. El daño pasa por grupos y
  los personajes caen al final (05.03 y 19). Se eligen en el editor de listas; si no, se unen
  solos. La IA usa el Orbe de resurrección (en lugar de la flecha de taquiones) al final de su
  fase de mando y de las fases de combate. Al Capitán y al Teniente les da su propia doctrina.
  Pendiente: [PRECISIÓN], revivir a la miniatura que elija el jugador y separar daño a mano
  entre personajes.
- Terreno según la sección 13: ligero y denso tapan la vista a través de su área; la
  infantería en un área con terreno denso queda oculta a más de 15" si no disparó en este
  turno ni en el anterior; y quien no atraviesa el denso lo rodea (`src/engine/rutas.ts`) o lo
  vuela con 2" menos. La IA lo cumple; al jugador se le avisa sin impedírselo.
- Escenografía: set «Campos de batalla: Armageddon». El layout 1-A sigue las cotas del
  diagrama oficial. Pendiente: cargar los demás (hay imagen de 1-B, 1-C y los tres del 2).
- El objetivo es el área de terreno completa (14.01 y 14.02). Suma el CO de las miniaturas que
  están en ella, estimadas según cuánto de la ficha queda dentro. Sin terreno cargado, 3"
  desde el marcador.
- La fase de combate va por pasos (`src/partida/combate.ts`): agruparse, combatir y consolidar,
  con combate a la carrera y la respuesta de quien queda trabado por una consolidación. Lo que
  la regla exige a cada miniatura se le pide a la ficha completa.
- Falta: aplicar solas las estratagemas del jugador y las demás de la IA.
- Reservas estratégicas (`src/partida/reservas.ts`): se eligen al desplegar, llegan desde la
  ronda 2 y se pierden al final de la 3. La IA guarda solo las que tienen Despliegue rápido.
- Huida desesperada con sus tiradas de riesgo, para los dos bandos.
- No cubre aún: transportes y acciones de misión.

**Hecho cuando:** una partida completa de 5 rondas se juega sin salir de Jugar. Con
eso se borra `?clasico`.

## Etapa 4 — Oponente intercambiable y motor determinista

Una interfaz `Oponente` con `planificar(informe, fase) → Plan`, que produce el mismo
`Plan` que ya valida `ia/validarPlan.ts`. Tiene tres implementaciones:

1. **Motor determinista local** (por defecto). Las directivas D6 de
   `src/data/ia/necrones.ts`, resueltas con la geometría del motor. Es instantáneo,
   funciona sin conexión y vale para cualquier facción con `rolIA`.
2. **LLM vía Worker** (opcional). Un toque, sin cambiar de app. Encaja como
   "comandante" que da la intención de la ronda, mientras el motor ejecuta.
3. **Copiar/pegar**, como respaldo.

Además cubre las fases de mando (PM y estratagemas) y de combate.

**Hecho cuando:** el turno enemigo completo sale con un toque y sin conexión.

## Etapa 5 — PWA

- Manifest e instalación en pantalla de inicio, a pantalla completa.
- Service worker para funcionar sin conexión.
- Fuentes servidas desde el propio sitio, no desde Google Fonts.
- Wake Lock para que la pantalla no se apague durante la partida.
- Carga diferida real de `corpusNavegador` (hoy se importa de forma estática).

**Hecho cuando:** la app se abre y se juega en modo avión.

## Etapa 6 — Escenarios y primer PvE

Un tipo `Escenario`, como dato, con:

- mapa y zonas;
- fuerzas enemigas iniciales y refuerzos por ronda;
- eventos que se disparan por ronda o por condición;
- condiciones de victoria y derrota;
- perfil de comportamiento por unidad ("horda", "guardián", "jefe"), que consume el
  motor determinista.

Las preguntas de P7 (cómo aparece un evento sin perderlo ni interrumpir de más, y qué
muestra la presentación del escenario) se responden aquí.

La partida estándar con primaria y secundarias pasa a ser un escenario más. Se entrega
un primer escenario PvE corto, de 3 rondas, para probar el formato.

**Hecho cuando:** se agrega un escenario nuevo solo con un archivo de datos, sin tocar
componentes.

---

## Dependencias

```
0 Prototipos ──► 1 Modelo Partida ──► 2 Inicio y Preparar ──► 3 Jugar ──► 6 Escenarios / PvE
                        │                                       ▲
                        └──────────► 4 Oponente ────────────────┘
5 PWA: independiente, en cualquier momento después de la etapa 2
```

La etapa 4 puede avanzar en paralelo a la 2 y la 3: la 3 usa el Táctico por
copiar/pegar hasta que el motor determinista esté listo.

---

## Decisiones de la etapa 0

*(Se completa durante la validación.)*

| Prototipo | Pregunta | Decisión | Fecha |
|---|---|---|---|
| P1 | Orientación de la tablet | Vertical, con tu borde abajo | 2026-12-11 |
| P1 | Tamaño y contenido de las fichas | Abierto: se mantienen las cuatro opciones (ícono, iniciales, número, nombre) hasta probar en la mesa. No bloquea la etapa 1 | 2026-12-11 |
| P1 | Precisión del toque y fluidez del arrastre | Validadas en Fire HD 8 (Firefox 143), el peor caso: toque al primer intento y arrastre fluido. Se mantienen hit test en pantalla, ficha elevada 44 px y arrastre limitado por rAF | 2026-12-08 |
| P1 | Lectura del mapa (fotos en `docs/tablet_tests/`) | Distancias junto al objetivo y bajo las fichas; sin nombre flotante de la seleccionada; iniciales desambiguadas; íconos SVG en vez de glifos | 2026-12-08 |
| P1 | Pantalla completa | Sí, botón en la barra; en la etapa 5 pasa a ser la PWA instalada | 2026-12-11 |
| P1 | Panel fijo o flotante | Flotante: aparece sobre el mapa solo con una ficha seleccionada. No hace falta tenerlo abierto mientras se juega | 2026-12-11 |
| P1 | Precisión del movimiento | Imán de ½" y de 1" al enemigo, más ajuste fino al soltar (±½" y confirmar). Precisión suficiente: ½" | 2026-12-10 |
| P1 | Identificación de fichas | Ícono por tipo deducido de las palabras clave, detalle según el zoom, marca de personaje en dorado, selección en el color del texto y leyenda por bando | 2026-12-11 |
| P1 | Emulador de Android Studio | Descartado para validar lo visual: fallas de repintado propias del emulador | 2026-12-10 |
| P2 | Patrón de acciones sobre una unidad | Radial (B): dos botones en abanico sobre la ficha, Avanzar +D6 y Quieta. Sin botón Mover: arrastrar ya es mover. Retirarse y Carga irían en el mismo abanico | 2026-12-12 |
| P2 | Contador de pendientes | Sí: «faltan N» en la barra; al tocarlo lleva a la siguiente unidad pendiente | 2026-12-12 |
| P2 | Deshacer: última acción o historial | Basta deshacer la última acción; no hace falta historial | 2026-12-12 |
| P3 | Presentación del turno enemigo | Una tarjeta por acción, con flecha roja y fantasma punteado en el destino. «Hecho» aplica el destino; «No cabe, lo ajusto» libera la ficha para arrastrarla; el D6 se tira en la misma tarjeta; deshacer por paso | 2026-12-14 |
| P3 | Posición de la tarjeta, uso del «¿Por qué?» y tiempo del turno | Abierto: se mide en la mesa real. La meta de menos de 3 minutos para 6 unidades se mantiene como referencia | 2026-12-14 |
| P4 | Modo de dados para ataques enemigos | Pasa a la etapa 3 | 2026-12-14 |
| P5 | Pasos del asistente | Pasa a la etapa 2 (Inicio y Preparar) | 2026-12-14 |
| P6 | Ubicación de la consulta | Pasa a la etapa 3 | 2026-12-14 |
| P7 | Presentación de eventos PvE | Pasa a la etapa 6 | 2026-12-14 |
