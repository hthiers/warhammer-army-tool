import { useState } from 'react'
import type { DatosFaccion } from '../types'
import type { EjercitoPartida, ListaEjercito, UnidadDeLista } from '../partida/tipos'
import { dpUsados, ejercitoDeLista, hayLugar, perfilDe, presupuestoDP, puedeLiderar, puntosDe, unirLideres } from '../partida/ejercito'
import { FACCIONES, FACCIONES_MAP } from '../data/facciones'
import { miniaturasPorDefecto } from '../data/tablero/estadoTablero'
import { IconoTipo, tipoDeFicha } from '../mapa/fichas'
import { Dialogo } from './Dialogo'
import styles from './PasoEjercito.module.css'

// ─── Paso «Tu ejército» / «El enemigo» ───────────────────────────────────────
//
// Eliges una lista guardada o armas una nueva; al guardarla queda fijada en la
// partida y disponible para la próxima. El mismo paso sirve para el ejército de
// la IA: una lista guardada vale para cualquiera de los dos bandos.

function nuevoId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `l-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/** El primer destacamento que cabe en el presupuesto mínimo: una lista nueva parte
 *  sin puntos, y empezar ya excedida confunde. */
function destacamentoInicial(faccion: DatosFaccion): string {
  return (faccion.destacamentos.find(d => d.dp <= presupuestoDP(0)) ?? faccion.destacamentos[0]).id
}

function listaVacia(faccion: DatosFaccion): ListaEjercito {
  return {
    id: nuevoId(),
    nombre: '',
    faccionId: faccion.id,
    destacamentos: [destacamentoInicial(faccion)],
    unidades: [],
    actualizada: new Date().toISOString(),
  }
}

function nombrePorDefecto(faccion: DatosFaccion, pts: number): string {
  return `${faccion.nombre} ${pts} pts`
}

interface Props {
  bando: 'propio' | 'oponente'
  elegido: EjercitoPartida | null
  listas: ListaEjercito[]
  onGuardarLista: (l: ListaEjercito) => void
  onBorrarLista: (id: string) => void
  onElegir: (e: EjercitoPartida) => void
}

export function PasoEjercito(props: Props) {
  const { bando, elegido, listas, onGuardarLista, onBorrarLista, onElegir } = props
  const [borrador, setBorrador] = useState<ListaEjercito | null>(null)
  const [borrando, setBorrando] = useState<ListaEjercito | null>(null)

  if (borrador) {
    return (
      <Editor
        inicial={borrador}
        onCancelar={() => setBorrador(null)}
        onGuardar={l => {
          onGuardarLista(l)
          onElegir(ejercitoDeLista(l))
          setBorrador(null)
        }}
      />
    )
  }

  const textoVacio =
    bando === 'propio'
      ? 'Aún no tienes listas guardadas. Arma la primera: queda guardada para las próximas partidas.'
      : 'Arma la fuerza que va a jugar la IA. También queda guardada para reusarla.'

  return (
    <div className={styles.elegir}>
      {listas.length === 0 && <p className={styles.vacio}>{textoVacio}</p>}

      <div className={styles.listas}>
        {listas.map(l => {
          const faccion = FACCIONES_MAP[l.faccionId]
          if (!faccion) return null
          const activa = elegido?.listaId === l.id
          return (
            <div key={l.id} className={activa ? styles.tarjetaActiva : styles.tarjeta}>
              <button className={styles.tarjetaPrincipal} onClick={() => onElegir(ejercitoDeLista(l))}>
                <span className={styles.marcaFaccion} style={{ background: faccion.color }} />
                <span className={styles.tarjetaTexto}>
                  <span className={styles.tarjetaNombre}>{l.nombre}</span>
                  <span className={styles.tarjetaDetalle}>
                    {faccion.nombre} · {puntosDe(faccion, l.unidades)} pts · {l.unidades.length} unidades
                  </span>
                </span>
                {activa && <span className={styles.elegida}>Elegida</span>}
              </button>
              <div className={styles.tarjetaAcciones}>
                <button className={styles.accion} onClick={() => setBorrador(l)}>
                  Editar
                </button>
                <button className={styles.accion} onClick={() => setBorrando(l)}>
                  Borrar
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <button className={styles.nuevaLista} onClick={() => setBorrador(listaVacia(FACCIONES[0]))}>
        + Nueva lista
      </button>

      {borrando && (
        <Dialogo
          titulo={`¿Borrar «${borrando.nombre}»?`}
          confirmar="Borrar"
          peligroso
          onCancelar={() => setBorrando(null)}
          onConfirmar={() => {
            onBorrarLista(borrando.id)
            setBorrando(null)
          }}
        >
          La lista desaparece de tus listas guardadas. Una partida que ya la usa no cambia.
        </Dialogo>
      )}
    </div>
  )
}

// ─── Editor de lista ─────────────────────────────────────────────────────────

function Editor(props: { inicial: ListaEjercito; onCancelar: () => void; onGuardar: (l: ListaEjercito) => void }) {
  const [lista, setLista] = useState(() => {
    const f = FACCIONES_MAP[props.inicial.faccionId]
    return { ...props.inicial, unidades: unirLideres(f, props.inicial.unidades) }
  })
  const faccion = FACCIONES_MAP[lista.faccionId]
  const pts = puntosDe(faccion, lista.unidades)
  const presupuesto = presupuestoDP(pts)
  const usados = dpUsados(faccion, lista.destacamentos)

  function cambiarFaccion(f: DatosFaccion) {
    if (f.id === lista.faccionId) return
    setLista({ ...lista, faccionId: f.id, destacamentos: [destacamentoInicial(f)], unidades: [] })
  }

  function alternarDestacamento(id: string) {
    const esta = lista.destacamentos.includes(id)
    // Siempre queda al menos uno.
    if (esta && lista.destacamentos.length === 1) return
    setLista({
      ...lista,
      destacamentos: esta ? lista.destacamentos.filter(d => d !== id) : [...lista.destacamentos, id],
    })
  }

  function cuantas(unidadId: string): number {
    return lista.unidades.filter(u => u.unidadId === unidadId).length
  }

  function agregar(unidadId: string) {
    const perfil = faccion.unidades.find(u => u.id === unidadId)
    if (!perfil) return
    const nueva: UnidadDeLista = { id: nuevoId(), unidadId, miniaturas: miniaturasPorDefecto(perfil) }
    setLista({ ...lista, unidades: unirLideres(faccion, [...lista.unidades, nueva]) })
  }

  function quitar(unidadId: string) {
    const i = lista.unidades.map(u => u.unidadId).lastIndexOf(unidadId)
    if (i < 0) return
    setLista({ ...lista, unidades: unirLideres(faccion, lista.unidades.filter((_, j) => j !== i)) })
  }

  function guardar() {
    const nombre = lista.nombre.trim() || nombrePorDefecto(faccion, pts)
    props.onGuardar({ ...lista, nombre, actualizada: new Date().toISOString() })
  }

  return (
    <div className={styles.editor}>
      <section className={styles.seccion}>
        <h3 className={styles.subtitulo}>Facción</h3>
        <div className={styles.fichas}>
          {FACCIONES.map(f => (
            <button
              key={f.id}
              className={f.id === lista.faccionId ? styles.chipActivo : styles.chip}
              onClick={() => cambiarFaccion(f)}
            >
              <span className={styles.marcaFaccion} style={{ background: f.color }} />
              {f.nombre}
            </button>
          ))}
        </div>
      </section>

      <section className={styles.seccion}>
        <h3 className={styles.subtitulo}>
          Destacamentos{' '}
          <span className={usados > presupuesto ? styles.dpExcede : styles.dp}>
            DP {usados}/{presupuesto}
          </span>
        </h3>
        <div className={styles.fichas}>
          {faccion.destacamentos.map(d => {
            const activo = lista.destacamentos.includes(d.id)
            return (
              <button
                key={d.id}
                className={activo ? styles.chipActivo : styles.chip}
                onClick={() => alternarDestacamento(d.id)}
              >
                {d.nombre} <span className={styles.chipDp}>{d.dp} DP</span>
              </button>
            )
          })}
        </div>
      </section>

      <section className={styles.seccion}>
        <h3 className={styles.subtitulo}>
          Unidades <span className={styles.dp}>{pts} pts</span>
        </h3>
        <ul className={styles.unidades}>
          {faccion.unidades.map(u => {
            const n = cuantas(u.id)
            return (
              <li key={u.id} className={n > 0 ? styles.unidadElegida : styles.unidad}>
                <span className={styles.icono} style={{ background: u.color }}>
                  <IconoTipo tipo={tipoDeFicha(u.palabrasClave)} tam={18} color="#fff" />
                </span>
                <span className={styles.unidadTexto}>
                  <span className={styles.unidadNombre}>{u.nombre}</span>
                  <span className={styles.unidadPts}>
                    {miniaturasPorDefecto(u)} {miniaturasPorDefecto(u) === 1 ? 'miniatura' : 'miniaturas'} · {u.pts} pts
                  </span>
                </span>
                <span className={styles.contador}>
                  <button className={styles.botonContador} disabled={n === 0} onClick={() => quitar(u.id)} aria-label={`Quitar ${u.nombre}`}>
                    −
                  </button>
                  <span className={styles.cantidad}>{n}</span>
                  <button className={styles.botonContador} onClick={() => agregar(u.id)} aria-label={`Agregar ${u.nombre}`}>
                    +
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <Lideres
        faccion={faccion}
        unidades={lista.unidades}
        onUnir={(id, lideraA) =>
          setLista({ ...lista, unidades: unirLideres(faccion, lista.unidades.map(u => (u.id === id ? { ...u, lideraA } : u))) })
        }
      />

      <div className={styles.pieEditor}>
        <label className={styles.campoNombre}>
          <span className={styles.subtitulo}>Nombre</span>
          <input
            className={styles.inputNombre}
            value={lista.nombre}
            placeholder={nombrePorDefecto(faccion, pts)}
            onChange={e => setLista({ ...lista, nombre: e.target.value })}
          />
        </label>
        <div className={styles.botonesEditor}>
          <button className={styles.cancelar} onClick={props.onCancelar}>
            Cancelar
          </button>
          <button className={styles.guardar} disabled={lista.unidades.length === 0} onClick={guardar}>
            Guardar y usar
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Quién lidera a quién ────────────────────────────────────────────────────

/** Los líderes y apoyos forman una sola unidad con la que lideran (19.01). */
function Lideres(props: {
  faccion: DatosFaccion
  unidades: UnidadDeLista[]
  onUnir: (id: string, lideraA: string | null) => void
}) {
  const { faccion, unidades, onUnir } = props
  const lideres = unidades.filter(u => perfilDe(faccion, u)?.adjunta)
  if (lideres.length === 0) return null
  const nombre = (u: UnidadDeLista) => {
    const iguales = unidades.filter(x => x.unidadId === u.unidadId)
    return `${perfilDe(faccion, u)?.nombre}${iguales.length > 1 ? ` ${iguales.indexOf(u) + 1}` : ''}`
  }
  return (
    <section className={styles.seccion}>
      <h3 className={styles.subtitulo}>Líderes y apoyos</h3>
      <p className={styles.notaLideres}>Van dentro de su unidad: se mueven, atacan y reciben daño con ella. Cada unidad admite un líder y un apoyo; el séquito, solo donde ya va un Criptecnólogo.</p>
      {lideres.map(l => {
        const perfil = perfilDe(faccion, l)!
        const destinos = unidades.filter(x => puedeLiderar(perfil, perfilDe(faccion, x)))
        return (
          <div key={l.id} className={styles.lider}>
            <span className={styles.unidadNombre}>
              {nombre(l)} <span className={styles.dp}>{perfil.adjunta!.rol}</span>
            </span>
            {destinos.length === 0 ? (
              <span className={styles.unidadPts}>No hay en la lista una unidad a la que pueda unirse.</span>
            ) : (
              <div className={styles.fichas}>
                {destinos.map(d => (
                  <button
                    key={d.id}
                    className={l.lideraA === d.id ? styles.chipActivo : styles.chip}
                    aria-pressed={l.lideraA === d.id}
                    disabled={!hayLugar(faccion, unidades, l, d)}
                    onClick={() => onUnir(l.id, d.id)}
                  >
                    {nombre(d)}
                  </button>
                ))}
                <button
                  className={l.lideraA ? styles.chip : styles.chipActivo}
                  aria-pressed={!l.lideraA}
                  onClick={() => onUnir(l.id, null)}
                >
                  Va solo
                </button>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
