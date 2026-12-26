import { useEffect, useMemo, useState } from 'react'
import type { Punto, UnidadEnMesa } from '../../types/tablero'
import { obtenerLayoutMesa } from '../../data/tablero/layouts'
import { distanciaEntrePuntos, movimiento } from '../../engine/geometria'
import { resolverUnidad } from '../../engine/informe'
import { ES_TACTIL, TOQUE_MIN_MM, cargarDispositivo, pxPorMm } from '../../mapa/dispositivos'
import { MapaJuego } from '../../mapa/MapaJuego'
import type { EstiloFicha } from '../../mapa/MapaJuego'
import { Campo, Icono, alternarPantallaCompleta, puedePantallaCompleta } from './ProtoMapa'
import { situacionInicial } from './ProtoTurno'
import { IconoTipo, calcularEtiquetas } from '../../mapa/fichas'
import base from './ProtoMapa.module.css'
import turno from './ProtoTurno.module.css'
import styles from './ProtoEnemigo.module.css'

// ─── P3 · Turno enemigo, acción por acción ────────────────────────────────────
//
// Preguntas que responde (design/plan-rediseno-ui.md):
// - ¿Se entiende cada acción sin leer la justificación?
// - ¿Cuánto tarda un turno de movimiento? Meta: menos de 3 minutos.
// - ¿La tarjeta tapa demasiado mapa?
//
// El guion es fijo, con datos falsos: el motor de IA real llega en la etapa 4.

type PosTarjeta = 'abajo' | 'arriba'

interface Opciones {
  tarjeta: PosTarjeta
  porqueSiempre: boolean
  estiloFicha: EstiloFicha
}

const OPCIONES_INICIALES: Opciones = { tarjeta: 'abajo', porqueSiempre: false, estiloFicha: 'icono' }
const CLAVE = 'proto-enemigo-opciones'

function cargarOpciones(): Opciones {
  try {
    const g = localStorage.getItem(CLAVE)
    if (g) return { ...OPCIONES_INICIALES, ...JSON.parse(g) }
  } catch {
    // ignorar
  }
  return OPCIONES_INICIALES
}

// ── Guion ─────────────────────────────────────────────────────────────────────

interface AccionEnemiga {
  id: string
  tipo: 'mover' | 'avanzar' | 'quieta'
  /** Hacia dónde va; el destino se recorta a lo que alcanza a mover. */
  meta?: Punto
  /** Distancia a la que se detiene de la meta (p. ej. fuera del rango de enfrentamiento). */
  parar?: number
  texto: string
  porque: string
}

const CENTRAL = { x: 22, y: 30 }
const EXPANSION_ENEMIGA = { x: 37, y: 41 }
const TU_EXPANSION = { x: 7, y: 19 }

const GUION: AccionEnemiga[] = [
  {
    id: 'oponente-guerreros-0',
    tipo: 'mover',
    meta: CENTRAL,
    texto: 'Mueven hacia el objetivo central',
    porque: 'Es el objetivo que más puntos da y nadie lo controla. Son la tropa de línea: OC 2 por miniatura.',
  },
  {
    id: 'oponente-senorSupremo-1',
    tipo: 'mover',
    meta: CENTRAL,
    parar: 4,
    texto: 'Sigue a los Guerreros hacia el centro',
    porque: 'Un personaje solo es vulnerable; se mantiene detrás de la escuadra que lidera.',
  },
  {
    id: 'oponente-guerreros-2',
    tipo: 'mover',
    meta: EXPANSION_ENEMIGA,
    texto: 'Se ponen sobre el objetivo de expansión',
    porque: 'Está en su mitad y lo pueden controlar sin exponerse.',
  },
  {
    id: 'oponente-skorpekh-3',
    tipo: 'mover',
    meta: { x: 24, y: 21 },
    parar: 6.5,
    texto: 'Se acercan a tus Intercesores de Asalto',
    porque: 'Son una unidad de combate: quedan a distancia de carga para la próxima fase.',
  },
  {
    id: 'oponente-lokhustPesados-4',
    tipo: 'quieta',
    texto: 'Se quedan quietos',
    porque: 'Ya ven a tus Erradicadores; sin moverse disparan con todo su armamento pesado.',
  },
  {
    id: 'oponente-acechanteTriarca-5',
    tipo: 'mover',
    meta: { x: 26, y: 40 },
    texto: 'Avanza a una posición con vista al centro',
    porque: 'Desde ahí apoya a los Guerreros y marca blancos para el resto del ejército.',
  },
  {
    id: 'oponente-enjambreEscarabeo-6',
    tipo: 'avanzar',
    meta: TU_EXPANSION,
    texto: 'Avanzan hacia tu objetivo de expansión',
    porque: 'Son rápidos y baratos: van a disputarte un objetivo aunque no puedan controlarlo (OC 0), para distraerte.',
  },
]

function hacia(desde: Punto, meta: Punto, d: number, parar = 0): Punto {
  const total = distanciaEntrePuntos(desde, meta)
  const recorrido = Math.max(0, Math.min(d, total - parar))
  if (total === 0) return desde
  return {
    x: desde.x + ((meta.x - desde.x) * recorrido) / total,
    y: desde.y + ((meta.y - desde.y) * recorrido) / total,
  }
}

const movDe = (u: UnidadEnMesa) => movimiento(resolverUnidad(u)?.stats.MOV ?? '0')

// ── Estado del turno ──────────────────────────────────────────────────────────

type Fase = 'inicio' | 'jugando' | 'fin'

interface Paso {
  indice: number
  unidades: UnidadEnMesa[]
  d6: Record<string, number>
}

function formatoTiempo(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function ProtoEnemigo() {
  const [op, setOp] = useState<Opciones>(cargarOpciones)
  const [unidades, setUnidades] = useState<UnidadEnMesa[]>(situacionInicial)
  const [fase, setFase] = useState<Fase>('inicio')
  const [indice, setIndice] = useState(0)
  const [d6, setD6] = useState<Record<string, number>>({})
  const [ajustando, setAjustando] = useState(false)
  const [verPorque, setVerPorque] = useState(false)
  const [historial, setHistorial] = useState<Paso[]>([])
  const [destacar, setDestacar] = useState<{ id: string; n: number } | null>(null)
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [inicio, setInicio] = useState(0)
  const [ahora, setAhora] = useState(0)
  const [ajustes, setAjustes] = useState(0)
  const [controlesAbiertos, setControlesAbiertos] = useState(false)
  const [encuadrar, setEncuadrar] = useState(0)

  useEffect(() => localStorage.setItem(CLAVE, JSON.stringify(op)), [op])

  // Cronómetro: mide cuánto tarda el turno enemigo completo.
  useEffect(() => {
    if (fase !== 'jugando') return
    const t = window.setInterval(() => setAhora(performance.now()), 1000)
    return () => window.clearInterval(t)
  }, [fase])

  const layout = obtenerLayoutMesa('hold', 'hold', 'a')!
  const disp = useMemo(cargarDispositivo, [])
  const radioToquePx = (TOQUE_MIN_MM * pxPorMm(disp)) / 2
  const marco = ES_TACTIL ? undefined : { width: disp.corto, height: disp.largo }
  const etiquetas = useMemo(() => calcularEtiquetas(unidades), [unidades])

  const accion = fase === 'jugando' ? GUION[indice] : null
  const actor = accion ? unidades.find(u => u.instanciaId === accion.id) ?? null : null
  const tiradaPendiente = accion?.tipo === 'avanzar' && d6[accion.id] == null

  const destino = useMemo(() => {
    if (!accion || !actor || !accion.meta || tiradaPendiente) return null
    const alcance = movDe(actor) + (accion.tipo === 'avanzar' ? d6[accion.id] ?? 0 : 0)
    return hacia(actor.pos, accion.meta, alcance, accion.parar)
  }, [accion, actor, d6, tiradaPendiente])

  const hechas = useMemo(() => new Set(GUION.slice(0, indice).map(a => a.id)), [indice])
  const bloqueadas = useMemo(
    () => new Set(unidades.map(u => u.instanciaId).filter(id => !(ajustando && id === accion?.id))),
    [unidades, ajustando, accion]
  )

  function cambiar<K extends keyof Opciones>(k: K, v: Opciones[K]) {
    setOp(prev => ({ ...prev, [k]: v }))
  }

  function irA(i: number) {
    setIndice(i)
    setAjustando(false)
    setVerPorque(false)
    if (i >= GUION.length) {
      setFase('fin')
      setAhora(performance.now())
      setSeleccionada(null)
      return
    }
    const id = GUION[i].id
    setSeleccionada(id)
    setDestacar(d => ({ id, n: (d?.n ?? 0) + 1 }))
  }

  function empezar() {
    setFase('jugando')
    const t = performance.now()
    setInicio(t)
    setAhora(t)
    irA(0)
  }

  function guardarPaso() {
    setHistorial(h => [...h, { indice, unidades, d6 }])
  }

  function hecho() {
    if (!accion) return
    guardarPaso()
    if (destino) setUnidades(prev => prev.map(u => (u.instanciaId === accion.id ? { ...u, pos: destino } : u)))
    irA(indice + 1)
  }

  /** «No cabe»: la ficha queda en su origen y se arrastra a donde quedó de verdad. */
  function handleMover(id: string, pos: Punto) {
    if (!ajustando || id !== accion?.id) return
    guardarPaso()
    setAjustes(n => n + 1)
    setUnidades(prev => prev.map(u => (u.instanciaId === id ? { ...u, pos } : u)))
    irA(indice + 1)
  }

  function tirar(valor: number) {
    if (!accion) return
    setD6(prev => ({ ...prev, [accion.id]: valor }))
  }

  function deshacer() {
    const ultimo = historial[historial.length - 1]
    if (!ultimo) return
    setHistorial(h => h.slice(0, -1))
    setUnidades(ultimo.unidades)
    setD6(ultimo.d6)
    if (fase === 'fin') setFase('jugando')
    irA(ultimo.indice)
  }

  function reiniciar() {
    setUnidades(situacionInicial())
    setFase('inicio')
    setIndice(0)
    setD6({})
    setHistorial([])
    setAjustando(false)
    setAjustes(0)
    setSeleccionada(null)
  }

  const movimientoDe = (id: string) => {
    const u = unidades.find(x => x.instanciaId === id)
    if (!u) return 0
    return movDe(u) + (d6[id] ?? 0)
  }

  const transcurrido = fase === 'inicio' ? 0 : ahora - inicio

  // ── Tarjeta de la acción ────────────────────────────────────────────────────
  const tarjeta = accion && actor && (() => {
    const et = etiquetas.get(actor.instanciaId)!
    const compacta = op.tarjeta === 'arriba'
    const d = destino ? Math.round(distanciaEntrePuntos(actor.pos, destino) * 10) / 10 : null
    const textoAccion =
      accion.tipo === 'quieta'
        ? accion.texto
        : tiradaPendiente
          ? `${accion.texto}: tira 1D6`
          : `${accion.texto} · ${d}"`
    const mostrarPorque = op.porqueSiempre || verPorque

    if (ajustando) {
      return (
        <div className={styles.ajuste}>
          Arrastra <strong>{et.completo}</strong> a donde quedó en la mesa y confirma con ✓.
          <button className={base.boton} onClick={() => setAjustando(false)}>
            Cancelar
          </button>
        </div>
      )
    }

    return (
      <div className={compacta ? styles.tarjetaArriba : styles.tarjetaAbajo}>
        <div className={styles.cabecera}>
          <span className={styles.miniFicha}>
            <IconoTipo tipo={et.tipo} tam={compacta ? 16 : 20} color="#fff" />
          </span>
          <span className={styles.quien}>{et.completo}</span>
          {!compacta && (
            <span className={styles.paso}>
              {indice + 1} de {GUION.length}
            </span>
          )}
        </div>
        <div className={compacta ? styles.textoCompacto : styles.texto}>{textoAccion}</div>
        {accion.tipo === 'avanzar' && !tiradaPendiente && (
          <div className={styles.nota}>
            Avance: {movDe(actor)}" + D6 ({d6[accion.id]}) = {movimientoDe(actor.instanciaId)}"
          </div>
        )}
        {mostrarPorque && <div className={styles.porque}>{accion.porque}</div>}

        {tiradaPendiente ? (
          <div className={styles.tirada}>
            <button className={turno.tirar} onClick={() => tirar(1 + Math.floor(Math.random() * 6))}>
              Tirar en la app
            </button>
            <div className={turno.caras}>
              {[1, 2, 3, 4, 5, 6].map(n => (
                <button key={n} className={turno.cara} onClick={() => tirar(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className={styles.botones}>
            {!op.porqueSiempre && (
              <button className={styles.secundario} onClick={() => setVerPorque(v => !v)}>
                {verPorque ? 'Ocultar' : '¿Por qué?'}
              </button>
            )}
            {accion.tipo !== 'quieta' && (
              <button className={styles.secundario} onClick={() => setAjustando(true)}>
                No cabe, lo ajusto
              </button>
            )}
            <button className={styles.hecho} onClick={hecho}>
              Hecho
            </button>
          </div>
        )}
      </div>
    )
  })()

  return (
    <div className={marco ? base.paginaMarco : base.paginaCompleta}>
      <div className={`${base.pantalla} ${base.pantallaVertical}`} style={marco}>
        <header className={base.barra}>
          <span className={base.fase}>
            <strong>Turno enemigo</strong> · Movimiento
          </span>
          {fase === 'jugando' && (
            <span className={styles.contador}>
              {indice + 1} / {GUION.length}
            </span>
          )}
          <span className={base.espacio} />
          <span className={styles.reloj}>{formatoTiempo(transcurrido)}</span>
          <button className={base.boton} onClick={deshacer} disabled={historial.length === 0} aria-label="Deshacer">
            <Icono d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />
          </button>
          <button className={base.boton} onClick={() => setEncuadrar(n => n + 1)} aria-label="Encuadrar">
            <Icono d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </button>
          {puedePantallaCompleta && (
            <button className={base.boton} onClick={alternarPantallaCompleta} aria-label="Pantalla completa">
              <Icono d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
            </button>
          )}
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
              onSeleccionar={id => setSeleccionada(id ?? accion?.id ?? null)}
              onMover={handleMover}
              onEscala={() => {}}
              bloqueadas={bloqueadas}
              atenuadas={hechas}
              movimientoDe={movimientoDe}
              flechas={destino && accion && !ajustando ? [{ id: accion.id, hasta: destino }] : undefined}
              mostrarControl
              mostrarHeridas
            />

            {fase === 'inicio' && (
              <div className={styles.aviso}>
                <strong>Turno de los Necrones</strong>
                <p>
                  La IA tiene {GUION.length} acciones de movimiento. Te muestra una a la vez: mueves la
                  miniatura en la mesa y tocas <em>Hecho</em>. Si no cabe donde dice, tocas{' '}
                  <em>No cabe</em> y la dejas donde quedó.
                </p>
                <button className={styles.hecho} onClick={empezar}>
                  Empezar
                </button>
              </div>
            )}

            {fase === 'fin' && (
              <div className={styles.aviso}>
                <strong>Movimiento enemigo terminado</strong>
                <p>
                  {GUION.length} acciones en <strong>{formatoTiempo(transcurrido)}</strong>
                  {ajustes > 0 ? `, con ${ajustes} ajuste${ajustes > 1 ? 's' : ''}` : ', sin ajustes'}. La meta del
                  plan es menos de 3:00.
                </p>
                <div className={turno.resumenBotones}>
                  <button className={base.boton} onClick={deshacer}>
                    Volver
                  </button>
                  <button className={styles.hecho} onClick={reiniciar}>
                    Reiniciar
                  </button>
                </div>
              </div>
            )}

            {op.tarjeta === 'arriba' && !ajustando && tarjeta}
          </div>
          {(op.tarjeta === 'abajo' || ajustando) && tarjeta && <aside className={styles.zonaAbajo}>{tarjeta}</aside>}
        </div>
      </div>

      {controlesAbiertos && (
        <div className={base.controles}>
          <div className={base.controlesCabecera}>
            <strong>Prototipo P3</strong>
            <button className={base.boton} onClick={() => setControlesAbiertos(false)}>
              Cerrar
            </button>
          </div>
          <Campo etiqueta="Tarjeta de la acción">
            <select value={op.tarjeta} onChange={e => cambiar('tarjeta', e.target.value as PosTarjeta)}>
              <option value="abajo">Abajo, grande</option>
              <option value="arriba">Arriba, compacta</option>
            </select>
          </Campo>
          <label className={base.check}>
            <input type="checkbox" checked={op.porqueSiempre} onChange={e => cambiar('porqueSiempre', e.target.checked)} />
            Mostrar siempre el porqué de cada acción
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
            Reiniciar el turno
          </button>
        </div>
      )}
    </div>
  )
}
