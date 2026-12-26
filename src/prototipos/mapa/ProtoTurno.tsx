import { useEffect, useMemo, useState } from 'react'
import type { Punto, UnidadEnMesa } from '../../types/tablero'
import { obtenerLayoutMesa } from '../../data/tablero/layouts'
import { terrenoDePiezas } from '../../data/tablero/footprints'
import { distanciaEntrePuntos, movimiento } from '../../engine/geometria'
import { resolverUnidad } from '../../engine/informe'
import { ES_TACTIL, TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../../mapa/dispositivos'
import { MapaJuego } from '../../mapa/MapaJuego'
import type { EstiloFicha } from '../../mapa/MapaJuego'
import { Campo, Icono, PanelUnidad, alternarPantallaCompleta, puedePantallaCompleta } from './ProtoMapa'
import { SITUACIONES } from './situaciones'
import base from './ProtoMapa.module.css'
import styles from './ProtoTurno.module.css'

// ─── P2 · Tu turno, guiado por fase ───────────────────────────────────────────
//
// Preguntas que responde (design/plan-rediseno-ui.md):
// - ¿Las acciones van en una hoja inferior, en un menú radial junto a la ficha, o
//   no hace falta menú (arrastrar y la app deduce)?
// - ¿Sirve el contador de unidades pendientes, o molesta?
// - ¿Basta deshacer la última acción, o hace falta un historial?
//
// Solo la fase de movimiento, con datos falsos. Avanzar suma un D6 al movimiento.

type Variante = 'hoja' | 'radial' | 'directo'
type ModoDeshacer = 'ultima' | 'historial'
/** Mover no es una acción a elegir: arrastrar la ficha ya es mover. */
type Accion = 'mover' | 'avanzar' | 'quieta'

interface Opciones {
  variante: Variante
  deshacer: ModoDeshacer
  contador: boolean
  estiloFicha: EstiloFicha
}

const OPCIONES_INICIALES: Opciones = {
  variante: 'radial',
  deshacer: 'ultima',
  contador: true,
  estiloFicha: 'icono',
}

const NOMBRE_VARIANTE: Record<Variante, string> = {
  hoja: 'A · Hoja: acciones en el panel de abajo',
  radial: 'B · Radial: botones alrededor de la ficha',
  directo: 'C · Directo: sin menú, arrastras y la app deduce',
}

const CLAVE = 'proto-turno-opciones'

function cargarOpciones(): Opciones {
  try {
    const g = localStorage.getItem(CLAVE)
    if (g) return { ...OPCIONES_INICIALES, ...JSON.parse(g) }
  } catch {
    // ignorar
  }
  return OPCIONES_INICIALES
}

interface EstadoUnidad {
  accion?: Accion
  d6?: number
  hecha: boolean
  /** Lo que hizo, para el panel: «Movió 4.5"». */
  resumen?: string
}

type Estados = Record<string, EstadoUnidad>

interface Paso {
  texto: string
  unidades: UnidadEnMesa[]
  estados: Estados
}

/** La situación estándar con algo de desgaste, para ver el arco de heridas. */
export function situacionInicial(): UnidadEnMesa[] {
  const sit = SITUACIONES.find(s => s.id === 'estandar')!
  return sit.unidades.map(u => {
    if (u.instanciaId === 'propio-intercesorAsalto-0') return { ...u, miniaturas: 7 }
    if (u.instanciaId === 'propio-dreadnoughtBallistus-3') return { ...u, heridasRestantes: 4 }
    if (u.instanciaId === 'oponente-guerreros-0') return { ...u, miniaturas: 4 }
    if (u.instanciaId === 'oponente-skorpekh-3') return { ...u, miniaturas: 2, heridasRestantes: 1 }
    return u
  })
}

const nombreDe = (u: UnidadEnMesa) => resolverUnidad(u)?.nombre ?? u.unidadId
const movBase = (u: UnidadEnMesa) => movimiento(resolverUnidad(u)?.stats.MOV ?? '0')

export function ProtoTurno() {
  const [op, setOp] = useState<Opciones>(cargarOpciones)
  const [unidades, setUnidades] = useState<UnidadEnMesa[]>(situacionInicial)
  const [estados, setEstados] = useState<Estados>({})
  const [historial, setHistorial] = useState<Paso[]>([])
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [destacar, setDestacar] = useState<{ id: string; n: number } | null>(null)
  const [dado, setDado] = useState<{ id: string; valor: number | null } | null>(null)
  const [terminada, setTerminada] = useState(false)
  const [controlesAbiertos, setControlesAbiertos] = useState(false)
  const [historialAbierto, setHistorialAbierto] = useState(false)
  const [encuadrar, setEncuadrar] = useState(0)

  useEffect(() => localStorage.setItem(CLAVE, JSON.stringify(op)), [op])

  const layout = obtenerLayoutMesa('hold', 'hold', 'a')!
  const terreno = useMemo(() => terrenoDePiezas(layout.piezas), [layout])
  const disp = useMemo(cargarDispositivo, [])
  const radioToquePx = (TOQUE_MIN_MM * pxPorMm(disp)) / 2
  const marco = ES_TACTIL ? undefined : { width: disp.corto, height: disp.largo }

  const propias = unidades.filter(u => u.bando === 'propio' && !u.marcas.includes('destruida'))
  const pendientes = propias.filter(u => !estados[u.instanciaId]?.hecha)
  const hechas = useMemo(
    () => new Set(Object.entries(estados).filter(([, e]) => e.hecha).map(([id]) => id)),
    [estados]
  )
  const bloqueadas = useMemo(
    () => new Set([...unidades.filter(u => u.bando !== 'propio').map(u => u.instanciaId), ...hechas]),
    [unidades, hechas]
  )

  const unidadSel = unidades.find(u => u.instanciaId === seleccionada) ?? null
  const estadoSel = seleccionada ? estados[seleccionada] : undefined
  const selEsPropiaPendiente = unidadSel?.bando === 'propio' && !estadoSel?.hecha

  function cambiar<K extends keyof Opciones>(k: K, v: Opciones[K]) {
    setOp(prev => ({ ...prev, [k]: v }))
  }

  function registrar(texto: string, nuevasUnidades: UnidadEnMesa[], nuevosEstados: Estados) {
    setHistorial(h => [...h, { texto, unidades, estados }])
    setUnidades(nuevasUnidades)
    setEstados(nuevosEstados)
  }

  function movimientoDe(id: string): number {
    const u = unidades.find(x => x.instanciaId === id)
    if (!u) return 0
    const e = estados[id]
    return movBase(u) + (e?.accion === 'avanzar' ? e.d6 ?? 0 : 0)
  }

  // ── Acciones ────────────────────────────────────────────────────────────────
  function handleMover(id: string, pos: Punto) {
    const u = unidades.find(x => x.instanciaId === id)!
    const d = Math.round(distanciaEntrePuntos(u.pos, pos) * 10) / 10
    const e = estados[id]
    const avanzo = e?.accion === 'avanzar'
    const resumen = avanzo ? `Avanzó ${d}" (MOV + D6 = ${movimientoDe(id)}")` : `Movió ${d}"`
    registrar(
      `${nombreDe(u)}: ${resumen.toLowerCase()}`,
      unidades.map(x => (x.instanciaId === id ? { ...x, pos } : x)),
      { ...estados, [id]: { ...e, accion: e?.accion ?? 'mover', hecha: true, resumen } }
    )
  }

  function quedarseQuieta(id: string) {
    const u = unidades.find(x => x.instanciaId === id)!
    registrar(`${nombreDe(u)}: se queda quieta`, unidades, {
      ...estados,
      [id]: { accion: 'quieta', hecha: true, resumen: 'Se quedó quieta' },
    })
  }

  function aplicarD6(id: string, valor: number) {
    const u = unidades.find(x => x.instanciaId === id)!
    // Sin tocar `unidades`: así el mapa conserva un movimiento pendiente (variante C).
    setHistorial(h => [...h, { texto: `${nombreDe(u)}: avanza, D6 = ${valor}`, unidades, estados }])
    setEstados(prev => ({ ...prev, [id]: { accion: 'avanzar', d6: valor, hecha: false } }))
    setDado(null)
  }

  function tirarEnApp(id: string) {
    const valor = 1 + Math.floor(Math.random() * 6)
    setDado({ id, valor })
    window.setTimeout(() => aplicarD6(id, valor), 900)
  }

  function deshacer() {
    const ultimo = historial[historial.length - 1]
    if (!ultimo) return
    setUnidades(ultimo.unidades)
    setEstados(ultimo.estados)
    setHistorial(h => h.slice(0, -1))
    setTerminada(false)
  }

  function volverA(i: number) {
    const paso = historial[i]
    setUnidades(paso.unidades)
    setEstados(paso.estados)
    setHistorial(h => h.slice(0, i))
    setTerminada(false)
    setHistorialAbierto(false)
  }

  function siguientePendiente() {
    if (pendientes.length === 0) return
    const i = pendientes.findIndex(u => u.instanciaId === seleccionada)
    const sig = pendientes[(i + 1) % pendientes.length]
    setSeleccionada(sig.instanciaId)
    setDestacar(d => ({ id: sig.instanciaId, n: (d?.n ?? 0) + 1 }))
  }

  function terminarFase() {
    const nuevos = { ...estados }
    for (const u of pendientes) nuevos[u.instanciaId] = { accion: 'quieta', hecha: true, resumen: 'Se quedó quieta' }
    registrar(`Fin del movimiento: ${pendientes.length} se quedan quietas`, unidades, nuevos)
    setSeleccionada(null)
    setTerminada(true)
  }

  function reiniciar() {
    setUnidades(situacionInicial())
    setEstados({})
    setHistorial([])
    setSeleccionada(null)
    setTerminada(false)
  }

  // ── Piezas de UI por variante ───────────────────────────────────────────────
  function BotonesAccion({ id }: { id: string }) {
    const e = estados[id]
    const clase = (a: Accion) => `${styles.accion} ${e?.accion === a ? styles.accionElegida : ''}`
    return (
      <>
        <button className={clase('avanzar')} onClick={() => setDado({ id, valor: null })} disabled={e?.accion === 'avanzar'}>
          {e?.accion === 'avanzar' ? `Avanza +${e.d6}"` : 'Avanzar +D6'}
        </button>
        <button className={clase('quieta')} onClick={() => quedarseQuieta(id)}>
          Quieta
        </button>
      </>
    )
  }

  const sobreSeleccion =
    op.variante === 'radial'
      ? ({ id, centro, radioPx, ancho }: { id: string; centro: Punto; radioPx: number; ancho: number }) => {
          const u = unidades.find(x => x.instanciaId === id)
          if (!u || u.bando !== 'propio' || estados[id]?.hecha || estados[id]?.accion) return null
          // Dos botones en abanico sobre la ficha; si no caben arriba, van abajo.
          // No hay «Mover»: arrastrar la ficha ya es mover.
          const d = radioPx + 46
          const arriba = centro.y - d - 30 > 0
          const angulos = arriba ? [-125, -55] : [125, 55]
          const etiquetas = ['avanzar', 'quieta'] as const
          return (
            <>
              {angulos.map((a, i) => {
                const rad = (a * Math.PI) / 180
                const x = Math.min(ancho - 34, Math.max(34, centro.x + Math.cos(rad) * d))
                const y = centro.y + Math.sin(rad) * d
                const accion = etiquetas[i]
                return (
                  <button
                    key={accion}
                    className={styles.radial}
                    style={{ left: x, top: y }}
                    onClick={() => (accion === 'avanzar' ? setDado({ id, valor: null }) : quedarseQuieta(id))}
                  >
                    {accion === 'avanzar' ? 'Avanzar' : 'Quieta'}
                  </button>
                )
              })}
            </>
          )
        }
      : undefined

  const extraAjuste =
    op.variante === 'directo'
      ? ({ id, recorrido, mov }: { id: string; recorrido: number; mov: number }) =>
          recorrido > mov && estados[id]?.accion !== 'avanzar' ? (
            <button className={styles.avanzarEnBarra} onClick={() => setDado({ id, valor: null })}>
              Avanzar +D6
            </button>
          ) : null
      : undefined

  const unidadDado = dado ? unidades.find(u => u.instanciaId === dado.id) ?? null : null

  return (
    <div className={marco ? base.paginaMarco : base.paginaCompleta}>
      <div className={`${base.pantalla} ${base.pantallaVertical}`} style={marco}>
        <header className={base.barra}>
          <span className={base.fase}>
            R2 · <strong>Movimiento</strong>
          </span>
          {op.contador && (
            <button
              className={pendientes.length > 0 ? styles.contador : styles.contadorListo}
              onClick={siguientePendiente}
              aria-label="Ir a la siguiente unidad pendiente"
            >
              {pendientes.length > 0 ? `faltan ${pendientes.length}` : 'listo'}
            </button>
          )}
          <span className={base.espacio} />
          {op.deshacer === 'ultima' ? (
            <button className={base.boton} onClick={deshacer} disabled={historial.length === 0} aria-label="Deshacer">
              <Icono d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />
            </button>
          ) : (
            <button
              className={`${base.boton} ${historialAbierto ? base.botonActivo : ''}`}
              onClick={() => setHistorialAbierto(v => !v)}
              disabled={historial.length === 0}
              aria-label="Historial"
            >
              <Icono d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />
            </button>
          )}
          <button className={base.boton} onClick={() => setEncuadrar(n => n + 1)} aria-label="Encuadrar">
            <Icono d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </button>
          {puedePantallaCompleta && (
            <button className={base.boton} onClick={alternarPantallaCompleta} aria-label="Pantalla completa">
              <Icono d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
            </button>
          )}
          <button className={styles.terminar} onClick={terminarFase} disabled={terminada}>
            Terminar
          </button>
          <button className={base.botonProto} onClick={() => setControlesAbiertos(v => !v)} aria-label="Opciones del prototipo">
            ⚙
          </button>
        </header>

        <div className={`${base.cuerpo} ${base.cuerpoFlotante}`}>
          <div className={base.mapa}>
            <MapaJuego
              unidades={unidades}
              layout={layout}
              rolPropio="defensor"
              asiento="abajo"
              girarSegunLado
              estiloFicha={op.estiloFicha}
              rejilla="arrastre"
              mostrarZonaToque={false}
              iman
              ajusteFino
              radioToquePx={radioToquePx}
              seleccionada={seleccionada}
              destacar={destacar}
              encuadrarSenal={encuadrar}
              onSeleccionar={setSeleccionada}
              onMover={handleMover}
              onEscala={() => {}}
              bloqueadas={bloqueadas}
              atenuadas={hechas}
              movimientoDe={movimientoDe}
              extraAjuste={extraAjuste}
              sobreSeleccion={sobreSeleccion}
              mostrarControl
              mostrarHeridas
            />

            {historialAbierto && (
              <div className={base.leyenda}>
                <div className={base.leyendaCabecera}>
                  <strong>Historial</strong>
                  <button className={base.boton} onClick={() => setHistorialAbierto(false)} aria-label="Cerrar historial">
                    <Icono d="M6 6l12 12M18 6L6 18" />
                  </button>
                </div>
                {historial.map((p, i) => (
                  <div key={i} className={styles.paso}>
                    <span className={styles.pasoTexto}>
                      {i + 1}. {p.texto}
                    </span>
                    <button className={styles.volver} onClick={() => volverA(i)}>
                      Deshacer desde aquí
                    </button>
                  </div>
                ))}
              </div>
            )}

            {terminada && (
              <div className={styles.resumen}>
                <strong>Movimiento terminado</strong>
                <ul>
                  {propias.map(u => (
                    <li key={u.instanciaId}>
                      <span>{nombreDe(u)}</span>
                      <span>{estados[u.instanciaId]?.resumen}</span>
                    </li>
                  ))}
                </ul>
                <p>Aquí seguiría la fase de disparo (no incluida en P2).</p>
                <div className={styles.resumenBotones}>
                  <button className={base.boton} onClick={deshacer}>
                    Volver
                  </button>
                  <button className={styles.terminar} onClick={reiniciar}>
                    Reiniciar
                  </button>
                </div>
              </div>
            )}
          </div>

          {unidadSel && !terminada && (
            <aside className={base.panel}>
              {selEsPropiaPendiente && op.variante === 'hoja' && (
                <div className={styles.acciones}>
                  <BotonesAccion id={unidadSel.instanciaId} />
                </div>
              )}
              {selEsPropiaPendiente && (
                <p className={styles.ayuda}>
                  {estadoSel?.accion === 'avanzar'
                    ? `Avanza: ${movBase(unidadSel)}" + D6 (${estadoSel.d6}) = ${movimientoDe(unidadSel.instanciaId)}". Arrástrala. No podrá disparar ni cargar.`
                    : op.variante === 'directo'
                      ? 'Arrástrala para moverla. Si pasas el anillo, podrás avanzar. Las que no muevas quedan quietas al terminar.'
                      : op.variante === 'radial'
                        ? 'Arrástrala para moverla, o elige Avanzar o Quieta sobre la ficha.'
                        : 'Arrástrala para moverla, o elige una acción.'}
                  {op.variante === 'directo' && (
                    <button className={styles.enlace} onClick={() => quedarseQuieta(unidadSel.instanciaId)}>
                      Dejar quieta
                    </button>
                  )}
                </p>
              )}
              {unidadSel.bando === 'propio' && estadoSel?.hecha && (
                <p className={styles.ayuda}>
                  {estadoSel.resumen}. Para cambiarlo, {op.deshacer === 'ultima' ? 'deshaz' : 'usa el historial'}.
                </p>
              )}
              <PanelUnidad unidad={unidadSel} unidades={unidades} terreno={terreno} />
            </aside>
          )}
        </div>

        {dado && unidadDado && (
          <div className={styles.fondoDialogo}>
            <div className={styles.dialogo}>
              <strong>Avanzar · {nombreDe(unidadDado)}</strong>
              <p>
                Tira 1D6 y súmalo a su movimiento de {movBase(unidadDado)}". Después no podrá disparar
                (salvo armas de Asalto) ni cargar.
              </p>
              {dado.valor != null ? (
                <div className={styles.dadoGrande}>{dado.valor}</div>
              ) : (
                <>
                  <button className={styles.tirar} onClick={() => tirarEnApp(dado.id)}>
                    Tirar en la app
                  </button>
                  <span className={styles.o}>o toca lo que salió en tu dado</span>
                  <div className={styles.caras}>
                    {[1, 2, 3, 4, 5, 6].map(n => (
                      <button key={n} className={styles.cara} onClick={() => aplicarD6(dado.id, n)}>
                        {n}
                      </button>
                    ))}
                  </div>
                  <button className={base.boton} onClick={() => setDado(null)}>
                    Cancelar
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {controlesAbiertos && (
        <div className={base.controles}>
          <div className={base.controlesCabecera}>
            <strong>Prototipo P2</strong>
            <button className={base.boton} onClick={() => setControlesAbiertos(false)}>
              Cerrar
            </button>
          </div>
          <Campo etiqueta="Acciones sobre una unidad">
            <select value={op.variante} onChange={e => cambiar('variante', e.target.value as Variante)}>
              {(Object.keys(NOMBRE_VARIANTE) as Variante[]).map(v => (
                <option key={v} value={v}>
                  {NOMBRE_VARIANTE[v]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Deshacer">
            <select value={op.deshacer} onChange={e => cambiar('deshacer', e.target.value as ModoDeshacer)}>
              <option value="ultima">Solo la última acción</option>
              <option value="historial">Historial: volver a cualquier punto</option>
            </select>
          </Campo>
          <label className={base.check}>
            <input type="checkbox" checked={op.contador} onChange={e => cambiar('contador', e.target.checked)} />
            Contador de unidades pendientes
          </label>
          <Campo etiqueta="Fichas">
            <select value={op.estiloFicha} onChange={e => cambiar('estiloFicha', e.target.value as EstiloFicha)}>
              <option value="icono">Ícono de tipo · iniciales o nombre según el zoom</option>
              <option value="iniciales">Iniciales + nº de miniaturas</option>
              <option value="numero">Solo nº de miniaturas</option>
              <option value="nombre">Nº de miniaturas + nombre siempre</option>
            </select>
          </Campo>
          <button className={base.boton} onClick={reiniciar}>
            Reiniciar la fase
          </button>
        </div>
      )}
    </div>
  )
}
