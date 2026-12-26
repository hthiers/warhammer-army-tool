import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Punto, Rol, UnidadEnMesa } from '../../types/tablero'
import { MESA_ALTO, MESA_ANCHO } from '../../types/tablero'
import { obtenerLayoutMesa } from '../../data/tablero/layouts'
import { terrenoDePiezas } from '../../data/tablero/footprints'
import { distancia, lineaDeVision } from '../../engine/geometria'
import { resolverUnidad } from '../../engine/informe'
import {
  DISPOSITIVOS,
  ES_TACTIL,
  TOQUE_MIN_MM,
  cargarDispositivo,
  guardarDispositivo,
  pxPorMm,
} from '../../mapa/dispositivos'
import { MapaJuego } from '../../mapa/MapaJuego'
import type { EstiloFicha, ModoRejilla } from '../../mapa/MapaJuego'
import { SITUACIONES } from './situaciones'
import { IconoTipo, NOMBRE_TIPO, TRAZO_ESTRELLA, calcularEtiquetas } from '../../mapa/fichas'
import type { TipoFicha } from '../../mapa/fichas'
import styles from './ProtoMapa.module.css'

// ─── P1 · Mapa en modo juego ──────────────────────────────────────────────────
//
// Preguntas que responde (design/plan-rediseno-ui.md):
// - ¿Qué orientación es cómoda con la tablet apoyada en el borde de la mesa?
// - ¿Se puede tocar una ficha de 1 miniatura al primer intento sin hacer zoom?
// - ¿Se lee el mapa a distancia de brazo (~60 cm)?

type Variante = 'vertical' | 'horizontal' | 'horizontal-girado'
type Marco = 'completa' | 'dispositivo'
type ModoPanel = 'fijo' | 'flotante'

interface Opciones {
  variante: Variante
  marco: Marco
  estiloFicha: EstiloFicha
  rejilla: ModoRejilla
  situacion: string
  rolPropio: Rol
  girarSegunLado: boolean
  mostrarZonaToque: boolean
  panel: ModoPanel
  iman: boolean
  ajusteFino: boolean
}

const OPCIONES_INICIALES: Opciones = {
  variante: 'vertical',
  marco: ES_TACTIL ? 'completa' : 'dispositivo',
  estiloFicha: 'icono',
  rejilla: 'arrastre',
  situacion: 'estandar',
  rolPropio: 'defensor',
  girarSegunLado: true,
  mostrarZonaToque: false,
  panel: 'flotante',
  iman: true,
  ajusteFino: true,
}

const CLAVE = 'proto-mapa-opciones'

function cargarOpciones(): Opciones {
  try {
    const g = localStorage.getItem(CLAVE)
    if (g) return { ...OPCIONES_INICIALES, ...JSON.parse(g) }
  } catch {
    // ignorar
  }
  return OPCIONES_INICIALES
}

const NOMBRE_VARIANTE: Record<Variante, string> = {
  vertical: 'Tablet vertical · panel abajo',
  horizontal: 'Tablet horizontal · panel al lado',
  'horizontal-girado': 'Tablet horizontal · mapa girado',
}

/** Rota la situación 180° si juegas de atacante: tus unidades siguen en tu zona. */
function situacionParaRol(unidades: UnidadEnMesa[], rol: Rol): UnidadEnMesa[] {
  if (rol === 'defensor') return unidades
  return unidades.map(u => ({ ...u, pos: { x: MESA_ANCHO - u.pos.x, y: MESA_ALTO - u.pos.y } }))
}

/** API de pantalla completa, con el prefijo que aún usan algunos navegadores. */
const raiz = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
const doc = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element }
export const puedePantallaCompleta = !!(raiz.requestFullscreen || raiz.webkitRequestFullscreen)

export function alternarPantallaCompleta() {
  if (doc.fullscreenElement || doc.webkitFullscreenElement) {
    if (doc.exitFullscreen) doc.exitFullscreen()
    else doc.webkitExitFullscreen?.()
  } else if (raiz.requestFullscreen) {
    raiz.requestFullscreen()
  } else {
    raiz.webkitRequestFullscreen?.()
  }
}

export function ProtoMapa() {
  const [op, setOp] = useState<Opciones>(cargarOpciones)
  const [disp, setDisp] = useState(cargarDispositivo)
  const [unidades, setUnidades] = useState<UnidadEnMesa[]>([])
  const [historial, setHistorial] = useState<UnidadEnMesa[][]>([])
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [escala, setEscala] = useState(0)
  const [encuadrar, setEncuadrar] = useState(0)
  const [controlesAbiertos, setControlesAbiertos] = useState(false)
  const [leyendaAbierta, setLeyendaAbierta] = useState(false)
  const [destacar, setDestacar] = useState<{ id: string; n: number } | null>(null)

  useEffect(() => localStorage.setItem(CLAVE, JSON.stringify(op)), [op])

  // Cambiar de situación o de rol reinicia la mesa.
  useEffect(() => {
    const sit = SITUACIONES.find(s => s.id === op.situacion) ?? SITUACIONES[0]
    setUnidades(situacionParaRol(sit.unidades, op.rolPropio))
    setHistorial([])
    setSeleccionada(null)
  }, [op.situacion, op.rolPropio])

  const layout = obtenerLayoutMesa('hold', 'hold', 'a')!
  const terreno = useMemo(() => terrenoDePiezas(layout.piezas), [layout])

  function cambiar<K extends keyof Opciones>(k: K, v: Opciones[K]) {
    setOp(prev => ({ ...prev, [k]: v }))
  }

  function handleMover(id: string, pos: Punto) {
    setHistorial(h => [...h, unidades])
    setUnidades(prev => prev.map(u => (u.instanciaId === id ? { ...u, pos } : u)))
  }

  function handleDeshacer() {
    if (historial.length === 0) return
    setUnidades(historial[historial.length - 1])
    setHistorial(h => h.slice(0, -1))
  }

  const horizontal = op.variante !== 'vertical'
  const marco =
    op.marco === 'dispositivo'
      ? horizontal
        ? { width: disp.largo, height: disp.corto }
        : { width: disp.corto, height: disp.largo }
      : undefined

  const mm = pxPorMm(disp)
  const radioToquePx = (TOQUE_MIN_MM * mm) / 2
  const peana1 = escala * 1 * 2 // ficha de 1 miniatura: radio 1"

  const unidadSel = unidades.find(u => u.instanciaId === seleccionada) ?? null

  return (
    <div className={op.marco === 'dispositivo' ? styles.paginaMarco : styles.paginaCompleta}>
      <div
        className={`${styles.pantalla} ${horizontal ? styles.pantallaHorizontal : styles.pantallaVertical}`}
        style={marco}
      >
        <header className={styles.barra}>
          <span className={styles.fase}>
            Ronda 2 · <strong>Tu turno</strong> · Movimiento
          </span>
          <span className={styles.espacio} />
          <button className={styles.boton} onClick={handleDeshacer} aria-label="Deshacer" disabled={historial.length === 0}>
            <Icono d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />
            <span className={styles.etiquetaBoton}>Deshacer</span>
          </button>
          <button
            className={`${styles.boton} ${leyendaAbierta ? styles.botonActivo : ''}`}
            onClick={() => setLeyendaAbierta(v => !v)}
            aria-label="Leyenda"
            aria-expanded={leyendaAbierta}
          >
            <Icono d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
            <span className={styles.etiquetaBoton}>Leyenda</span>
          </button>
          <button className={styles.boton} onClick={() => setEncuadrar(n => n + 1)} aria-label="Encuadrar">
            <Icono d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            <span className={styles.etiquetaBoton}>Encuadrar</span>
          </button>
          {puedePantallaCompleta && (
            <button
              className={styles.boton}
              onClick={alternarPantallaCompleta}
              aria-label="Pantalla completa"
            >
              <Icono d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
            </button>
          )}
          <button
            className={styles.botonProto}
            onClick={() => setControlesAbiertos(v => !v)}
            aria-label="Opciones del prototipo"
          >
            ⚙
          </button>
        </header>

        <div className={`${styles.cuerpo} ${op.panel === 'flotante' ? styles.cuerpoFlotante : ''}`}>
          <div className={styles.mapa}>
            <MapaJuego
              unidades={unidades}
              layout={layout}
              rolPropio={op.rolPropio}
              asiento={op.variante === 'horizontal-girado' ? 'izquierda' : 'abajo'}
              girarSegunLado={op.girarSegunLado}
              estiloFicha={op.estiloFicha}
              rejilla={op.rejilla}
              mostrarZonaToque={op.mostrarZonaToque}
              iman={op.iman}
              ajusteFino={op.ajusteFino}
              radioToquePx={radioToquePx}
              seleccionada={seleccionada}
              destacar={destacar}
              encuadrarSenal={encuadrar}
              onSeleccionar={setSeleccionada}
              onMover={handleMover}
              onEscala={setEscala}
            />
            {leyendaAbierta && (
              <Leyenda
                unidades={unidades}
                seleccionada={seleccionada}
                onElegir={id => {
                  setSeleccionada(id)
                  setDestacar(d => ({ id, n: (d?.n ?? 0) + 1 }))
                  setLeyendaAbierta(false)
                }}
                onCerrar={() => setLeyendaAbierta(false)}
              />
            )}
          </div>

          {(op.panel === 'fijo' || unidadSel) && (
          <aside className={styles.panel}>
            {unidadSel ? (
              <PanelUnidad unidad={unidadSel} unidades={unidades} terreno={terreno} />
            ) : (
              <p className={styles.vacio}>
                Toca una ficha para ver su información. Arrástrala para moverla. Dos dedos para
                zoom; doble toque en vacío para encuadrar.
              </p>
            )}
          </aside>
          )}
        </div>
      </div>

      {controlesAbiertos && (
        <div className={styles.controles}>
          <div className={styles.controlesCabecera}>
            <strong>Prototipo P1</strong>
            <button className={styles.boton} onClick={() => setControlesAbiertos(false)}>
              Cerrar
            </button>
          </div>

          <Campo etiqueta="Variante">
            <select value={op.variante} onChange={e => cambiar('variante', e.target.value as Variante)}>
              {(Object.keys(NOMBRE_VARIANTE) as Variante[]).map(v => (
                <option key={v} value={v}>
                  {NOMBRE_VARIANTE[v]}
                </option>
              ))}
            </select>
          </Campo>

          <Campo etiqueta="Fichas">
            <select value={op.estiloFicha} onChange={e => cambiar('estiloFicha', e.target.value as EstiloFicha)}>
              <option value="icono">Ícono de tipo · iniciales o nombre según el zoom</option>
              <option value="iniciales">Iniciales + nº de miniaturas</option>
              <option value="numero">Solo nº de miniaturas (nombre al tocar)</option>
              <option value="nombre">Nº de miniaturas + nombre siempre</option>
            </select>
          </Campo>

          <Campo etiqueta="Situación">
            <select value={op.situacion} onChange={e => cambiar('situacion', e.target.value)}>
              {SITUACIONES.map(s => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <p className={styles.ayuda}>{SITUACIONES.find(s => s.id === op.situacion)?.desc}</p>

          <Campo etiqueta="Tu rol">
            <select value={op.rolPropio} onChange={e => cambiar('rolPropio', e.target.value as Rol)}>
              <option value="defensor">Defensor (borde inferior de la mesa)</option>
              <option value="atacante">Atacante (borde superior de la mesa)</option>
            </select>
          </Campo>

          <label className={styles.check}>
            <input
              type="checkbox"
              checked={op.girarSegunLado}
              onChange={e => cambiar('girarSegunLado', e.target.checked)}
            />
            Girar la mesa para ver desde tu lado
          </label>

          <Campo etiqueta="Panel de unidad">
            <select value={op.panel} onChange={e => cambiar('panel', e.target.value as ModoPanel)}>
              <option value="fijo">Fijo (le quita espacio al mapa)</option>
              <option value="flotante">Flotante (solo con una ficha seleccionada)</option>
            </select>
          </Campo>

          <Campo etiqueta="Rejilla">
            <select value={op.rejilla} onChange={e => cambiar('rejilla', e.target.value as ModoRejilla)}>
              <option value="arrastre">Solo al arrastrar</option>
              <option value="siempre">Siempre</option>
              <option value="nunca">Nunca</option>
            </select>
          </Campo>

          <label className={styles.check}>
            <input
              type="checkbox"
              checked={op.mostrarZonaToque}
              onChange={e => cambiar('mostrarZonaToque', e.target.checked)}
            />
            Mostrar zona tocable ({TOQUE_MIN_MM} mm)
          </label>

          <label className={styles.check}>
            <input type="checkbox" checked={op.iman} onChange={e => cambiar('iman', e.target.checked)} />
            Imán al mover (½" y 1" del enemigo)
          </label>

          <label className={styles.check}>
            <input
              type="checkbox"
              checked={op.ajusteFino}
              onChange={e => cambiar('ajusteFino', e.target.checked)}
            />
            Ajuste fino al soltar (±½" y confirmar)
          </label>

          <Campo etiqueta="Marco">
            <select value={op.marco} onChange={e => cambiar('marco', e.target.value as Marco)}>
              <option value="dispositivo">Tamaño de la tablet de referencia</option>
              <option value="completa">Pantalla completa (celular)</option>
            </select>
          </Campo>

          <Campo etiqueta="Tablet de referencia">
            <select
              value={disp.id}
              onChange={e => {
                guardarDispositivo(e.target.value)
                setDisp(DISPOSITIVOS.find(d => d.id === e.target.value)!)
              }}
            >
              {DISPOSITIVOS.map(d => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </Campo>

          <div className={styles.metricas}>
            <div>
              Escala: <strong>{escala.toFixed(1)} px/pulgada</strong>
            </div>
            <div>
              Ficha de 1 miniatura: {Math.round(peana1)} px ≈ {(peana1 / mm).toFixed(1)} mm
            </div>
            <div>
              Zona tocable mínima: {Math.round(radioToquePx * 2)} px = {TOQUE_MIN_MM} mm
            </div>
          </div>

          <a className={styles.enlace} href="?proto">
            ← Prototipos
          </a>
        </div>
      )}
    </div>
  )
}

/** Íconos en SVG: los glifos Unicode (⛶) no existen en todas las fuentes y la
 *  Fire HD 8 los dibujaba como un cuadrado negro. */
/** Lista de fichas por bando: tocar una la selecciona y la hace destellar. */
function Leyenda(props: {
  unidades: UnidadEnMesa[]
  seleccionada: string | null
  onElegir: (id: string) => void
  onCerrar: () => void
}) {
  const { unidades, seleccionada, onElegir, onCerrar } = props
  const etiquetas = useMemo(() => calcularEtiquetas(unidades), [unidades])
  const vivas = unidades.filter(u => !u.marcas.includes('destruida'))
  const tipos = [...new Set(vivas.map(u => etiquetas.get(u.instanciaId)!.tipo))] as TipoFicha[]
  const hayPersonajes = vivas.some(u => etiquetas.get(u.instanciaId)!.personaje)

  const grupo = (titulo: string, bando: UnidadEnMesa['bando']) => {
    const lista = vivas.filter(u => u.bando === bando)
    if (lista.length === 0) return null
    return (
      <section>
        <h3 className={styles.leyendaTitulo}>{titulo}</h3>
        {lista.map(u => {
          const et = etiquetas.get(u.instanciaId)!
          return (
            <button
              key={u.instanciaId}
              className={`${styles.leyendaFila} ${u.instanciaId === seleccionada ? styles.leyendaFilaSel : ''}`}
              onClick={() => onElegir(u.instanciaId)}
            >
              <span className={bando === 'propio' ? styles.miniFichaPropia : styles.miniFichaEnemiga}>
                <IconoTipo tipo={et.tipo} tam={18} color="#fff" />
              </span>
              <span className={styles.leyendaIni}>{et.ini}</span>
              <span className={styles.leyendaNombre}>
                {et.completo}
                {et.personaje && (
                  <svg className={styles.leyendaEstrella} viewBox="0 0 24 24" aria-label="Personaje">
                    <path d={TRAZO_ESTRELLA} />
                  </svg>
                )}
              </span>
              <span className={styles.leyendaMinis}>{u.miniaturas}</span>
            </button>
          )
        })}
      </section>
    )
  }

  return (
    <div className={styles.leyenda} onPointerDown={e => e.stopPropagation()}>
      <div className={styles.leyendaCabecera}>
        <strong>Leyenda</strong>
        <button className={styles.boton} onClick={onCerrar} aria-label="Cerrar leyenda">
          <Icono d="M6 6l12 12M18 6L6 18" />
        </button>
      </div>
      {grupo('Tus unidades', 'propio')}
      {grupo('Enemigas', 'oponente')}
      <section className={styles.leyendaSimbolos}>
        {tipos.map(t => (
          <span key={t} className={styles.simbolo}>
            <IconoTipo tipo={t} tam={16} />
            {NOMBRE_TIPO[t]}
          </span>
        ))}
        {hayPersonajes && (
          <span className={styles.simbolo}>
            <svg className={styles.leyendaEstrella} viewBox="0 0 24 24" aria-hidden>
              <path d={TRAZO_ESTRELLA} />
            </svg>
            Personaje
          </span>
        )}
      </section>
    </div>
  )
}

export function Icono({ d }: { d: string }) {
  return (
    <svg
      className={styles.icono}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  )
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className={styles.campo}>
      <span>{etiqueta}</span>
      {children}
    </label>
  )
}

export function PanelUnidad({
  unidad,
  unidades,
  terreno,
}: {
  unidad: UnidadEnMesa
  unidades: UnidadEnMesa[]
  terreno: ReturnType<typeof terrenoDePiezas>
}) {
  const perfil = resolverUnidad(unidad)
  if (!perfil) return null
  const propio = unidad.bando === 'propio'
  const cercanas = unidades
    .filter(u => u.bando !== unidad.bando)
    .map(u => ({ u, d: distancia(unidad, u), ldv: lineaDeVision(unidad, u, terreno) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)

  return (
    <div className={styles.unidad}>
      <div className={styles.unidadCabecera}>
        <span className={propio ? styles.marcaPropia : styles.marcaEnemiga} />
        <h2 className={styles.unidadNombre}>{perfil.nombre}</h2>
      </div>
      <div className={styles.stats}>
        <Stat k="MOV" v={perfil.stats.MOV} />
        <Stat k="RES" v={perfil.stats.RES} />
        <Stat k="SALV" v={perfil.stats.SALV} />
        <Stat k="HER" v={perfil.stats.HER} />
        <Stat k="OC" v={perfil.stats.OC} />
        <Stat k="Minis" v={unidad.miniaturas} />
      </div>
      <ul className={styles.cercanas}>
        {cercanas.map(c => (
          <li key={c.u.instanciaId}>
            <span>{resolverUnidad(c.u)?.nombre}</span>
            <span className={c.ldv ? styles.conLdv : styles.sinLdv}>
              {c.d}" {c.ldv ? '· LdV' : '· sin LdV'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string | number }) {
  return (
    <div className={styles.stat}>
      <span>{k}</span>
      <strong>{v}</strong>
    </div>
  )
}
