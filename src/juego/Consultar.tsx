import { useState } from 'react'
import type { ArmaCombate, ArmaDistancia, Estratagema } from '../types'
import type { Fase, Lado, UnidadEnMesa } from '../types/tablero'
import { FACCIONES_MAP } from '../data/facciones'
import { GLOSARIO, GUIA_RAPIDA } from '../data/guiaRapida'
import { componentesDe } from '../engine/adjuntas'
import { heridasMaximas, heridasTotales } from '../engine/heridas'
import { resolverUnidad } from '../engine/informe'
import { Icono, TRAZOS } from '../mapa/Icono'
import type { MiEstratagema } from '../partida/misEstratagemas'
import { misEstratagemas } from '../partida/misEstratagemas'
import type { Partida } from '../partida/tipos'
import styles from './Consultar.module.css'

// ─── Consultar ───────────────────────────────────────────────────────────────
//
// Fichas, estratagemas, reglas y registro encima del mapa. No interrumpe nada: un ataque
// a medio resolver sigue donde estaba al cerrar.

export type PestanaConsulta = 'unidad' | 'estratagemas' | 'reglas' | 'registro'

const PESTANAS: [PestanaConsulta, string][] = [
  ['unidad', 'Unidad'],
  ['estratagemas', 'Estratagemas'],
  ['reglas', 'Reglas'],
  ['registro', 'Registro'],
]

const FASE: Record<Fase, string> = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
  final: 'Final',
}

interface Props {
  partida: Partida
  pestana: PestanaConsulta
  unidadId: string | null
  onPestana: (p: PestanaConsulta) => void
  onUnidad: (id: string) => void
  onUsar: (e: Estratagema, u: UnidadEnMesa) => void
  onCerrar: () => void
}

const nombreDe = (u: UnidadEnMesa) => resolverUnidad(u)?.nombre ?? u.unidadId

export function Consultar({ partida, pestana, unidadId, onPestana, onUnidad, onUsar, onCerrar }: Props) {
  return (
    <section className={styles.panel} aria-label="Consultar">
      <div className={styles.cabecera}>
        <div className={styles.pestanas} role="tablist">
          {PESTANAS.map(([id, nombre]) => (
            <button
              key={id}
              role="tab"
              aria-selected={id === pestana}
              className={id === pestana ? styles.pestanaSel : styles.pestana}
              onClick={() => onPestana(id)}
            >
              {nombre}
            </button>
          ))}
        </div>
        <button className={styles.cerrar} onClick={onCerrar} aria-label="Cerrar consulta">
          <Icono d={TRAZOS.cerrar} />
        </button>
      </div>
      <div className={styles.contenido} key={pestana}>
        {pestana === 'unidad' && <Ficha partida={partida} unidadId={unidadId} onUnidad={onUnidad} />}
        {pestana === 'estratagemas' && <Estratagemas partida={partida} onUsar={onUsar} />}
        {pestana === 'reglas' && <Reglas partida={partida} />}
        {pestana === 'registro' && <Registro partida={partida} />}
      </div>
    </section>
  )
}

// ── Unidad ───────────────────────────────────────────────────────────────────

function Ficha(props: { partida: Partida; unidadId: string | null; onUnidad: (id: string) => void }) {
  const { partida, unidadId, onUnidad } = props
  const { unidades } = partida.mesa
  const u = unidades.find(x => x.instanciaId === unidadId) ?? unidades.find(x => x.bando === 'propio') ?? unidades[0]
  const perfil = u && resolverUnidad(u)
  if (!u || !perfil) return <p>No hay unidades en la mesa.</p>

  const grupo = (titulo: string, bando: Lado) => {
    const lista = unidades.filter(x => x.bando === bando)
    const repetidas = (x: UnidadEnMesa) => lista.filter(y => y.unidadId === x.unidadId)
    return (
      <optgroup label={titulo}>
        {lista.map(x => (
          <option key={x.instanciaId} value={x.instanciaId}>
            {nombreDe(x)}
            {repetidas(x).length > 1 && ` ${repetidas(x).indexOf(x) + 1}`}
            {x.marcas.includes('destruida') && ' (destruida)'}
          </option>
        ))}
      </optgroup>
    )
  }
  const { stats } = perfil
  const especiales = [...perfil.distancia, ...perfil.combate].flatMap(a => (a.especial ?? '').split(/,\s*/)).filter(Boolean)
  const glosario = GLOSARIO.filter(g => especiales.some(e => g.clave.test(e)))

  return (
    <>
      <select className={styles.selector} value={u.instanciaId} onChange={e => onUnidad(e.target.value)} aria-label="Unidad">
        {grupo('Tus unidades', 'propio')}
        {grupo('Unidades de la IA', 'oponente')}
      </select>
      {componentesDe(u).map((c, i, todos) => (
        <div key={i}>
          {todos.length > 1 && (
            <p className={styles.dato}>
              <strong>{c.perfil.nombre}</strong>: {c.miniaturas === 0 ? (c.iniciales === 1 ? 'eliminado' : 'eliminados') : `${c.miniaturas} de ${c.iniciales}`}
            </p>
          )}
          <div className={styles.stats}>
            {(['MOV', 'RES', 'SALV', 'INV', 'HER', 'LID', 'OC'] as const).map(k => (
              <span key={k} className={styles.stat}>
                <span>{k}</span>
                <strong>{c.perfil.stats[k]}</strong>
              </span>
            ))}
          </div>
        </div>
      ))}
      {u.adjuntos && (
        <p className={styles.dato}>
          Es una sola unidad. La atacan contra la RES de la tropa mientras quede alguna, y sus personajes son los últimos en recibir daño.
        </p>
      )}
      <p className={styles.dato}>
        {u.marcas.includes('destruida')
          ? 'Destruida.'
          : `Quedan ${u.miniaturas} de ${u.miniaturasIniciales ?? u.miniaturas} minis, ${heridasTotales(u, stats.HER)} de ${heridasMaximas(u, stats.HER)} heridas.${u.marcas.includes('acobardada') ? ' Acobardada.' : ''}`}
      </p>
      <Armas titulo="Armas a distancia" armas={perfil.distancia} />
      <Armas titulo="Armas de combate" armas={perfil.combate} />
      {glosario.length > 0 && (
        <details className={styles.tema}>
          <summary>Qué hacen sus reglas de arma</summary>
          <Glosario lista={glosario} />
        </details>
      )}
      {perfil.habilidades.length > 0 && <h3 className={styles.titulo}>Habilidades</h3>}
      {perfil.habilidades.map(h => (
        <p key={h.nombre} className={styles.parrafo}>
          <strong>{h.nombre}.</strong> {h.desc}
        </p>
      ))}
      {perfil.adjunta && (
        <p className={styles.parrafo}>
          <strong>{perfil.adjunta.rol}.</strong> Puede unirse a: {perfil.adjunta.unidades.join(', ')}.
        </p>
      )}
      <p className={styles.dato}>Claves: {perfil.palabrasClave.join(', ')}</p>
    </>
  )
}

function Armas({ titulo, armas }: { titulo: string; armas: (ArmaDistancia | ArmaCombate)[] }) {
  if (armas.length === 0) return null
  const aDistancia = 'rango' in armas[0]
  return (
    <table className={styles.armas}>
      <thead>
        <tr>
          <th>{titulo}</th>
          {aDistancia && <th>Alc.</th>}
          <th>A</th>
          <th>{aDistancia ? 'HP' : 'HA'}</th>
          <th>F</th>
          <th>FP</th>
          <th>D</th>
        </tr>
      </thead>
      <tbody>
        {armas.map((a, i) => (
          <tr key={i}>
            <td>
              {a.nombre}
              {a.especial && <small>{a.especial}</small>}
            </td>
            {'rango' in a && <td>{a.rango}</td>}
            <td>{a.A}</td>
            <td>{'HP' in a ? a.HP : a.HA}</td>
            <td>{a.F}</td>
            <td>{a.FP}</td>
            <td>{a.D}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const Glosario = ({ lista }: { lista: typeof GLOSARIO }) => (
  <ul className={styles.lista}>
    {lista.map(g => (
      <li key={g.nombre}>
        <strong>{g.nombre}.</strong> {g.texto}
      </li>
    ))}
  </ul>
)

// ── Estratagemas ─────────────────────────────────────────────────────────────

function Estratagemas({ partida, onUsar }: { partida: Partida; onUsar: Props['onUsar'] }) {
  const todas = misEstratagemas(partida)
  const ahora = todas.filter(m => m.ahora).sort((a, b) => Number(a.motivo !== null) - Number(b.motivo !== null))
  const despues = todas.filter(m => !m.ahora)
  const { pm, fase, turnoDe } = partida.juego
  return (
    <>
      <p className={styles.dato}>
        Tienes <strong>{pm.propio} PM</strong>. {turnoDe === 'propio' ? 'Tu turno' : 'Turno de la IA'}, {FASE[fase].toLowerCase()}.
      </p>
      <h3 className={styles.titulo}>Para esta fase</h3>
      {ahora.length === 0 && <p className={styles.parrafo}>Ninguna de tus estratagemas se usa en este momento.</p>}
      {ahora.map(m => (
        <Tarjeta key={m.e.id} m={m} onUsar={onUsar} />
      ))}
      <details className={styles.tema}>
        <summary>En otros momentos ({despues.length})</summary>
        {despues.map(m => (
          <Tarjeta key={m.e.id} m={m} />
        ))}
      </details>
    </>
  )
}

function Tarjeta({ m, onUsar }: { m: MiEstratagema; onUsar?: Props['onUsar'] }) {
  const { e, motivo, unidades } = m
  const [eligiendo, setEligiendo] = useState(false)
  const apagada = onUsar && motivo !== null
  return (
    <article className={apagada ? styles.tarjetaNo : styles.tarjeta}>
      <div className={styles.tarjetaTitulo}>
        <strong>{e.nombre}</strong>
        <span className={styles.pm}>{e.pm} PM</span>
      </div>
      <p>
        <b>Cuándo:</b> {e.cuando}
      </p>
      <p>
        <b>Blanco:</b> {e.blanco}
      </p>
      <p>
        <b>Efecto:</b> {e.efecto}
      </p>
      {e.restricciones && (
        <p>
          <b>Límite:</b> {e.restricciones}
        </p>
      )}
      {onUsar &&
        (motivo ? (
          <p className={styles.motivo}>{motivo}</p>
        ) : eligiendo ? (
          <div className={styles.eleccion}>
            <span>¿En qué unidad?</span>
            {unidades.map(u => (
              <button key={u.instanciaId} className={styles.boton} onClick={() => onUsar(e, u)}>
                {nombreDe(u)}
              </button>
            ))}
            <button className={styles.boton} onClick={() => setEligiendo(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button className={styles.usar} onClick={() => setEligiendo(true)}>
            Usar
          </button>
        ))}
    </article>
  )
}

// ── Reglas ───────────────────────────────────────────────────────────────────

function Reglas({ partida }: { partida: Partida }) {
  const { fase } = partida.juego
  // La fase actual, primero y abierta.
  const temas = [...GUIA_RAPIDA].sort((a, b) => Number(b.fase === fase) - Number(a.fase === fase))
  const ej = partida.preparacion.ejercito
  const faccion = ej ? FACCIONES_MAP[ej.faccionId] : undefined
  const destacamentos = ej && faccion ? ej.destacamentos.flatMap(d => faccion.reglas[d] ?? []) : []
  return (
    <>
      {temas.map(t => (
        <details key={t.id} className={styles.tema} open={t.fase === fase}>
          <summary>{t.titulo}</summary>
          <ul className={styles.lista}>
            {t.puntos.map(p => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {t.tabla && (
            <table className={styles.tabla}>
              <tbody>
                {t.tabla.map(([a, b]) => (
                  <tr key={a}>
                    <td>{a}</td>
                    <td>
                      <strong>{b}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
      ))}
      <details className={styles.tema}>
        <summary>Reglas de arma</summary>
        <Glosario lista={GLOSARIO} />
      </details>
      {faccion && (
        <details className={styles.tema}>
          <summary>Tu ejército: {faccion.nombre}</summary>
          {faccion.reglasFaccion.map(r => (
            <p key={r.id} className={styles.parrafo}>
              <strong>{r.nombre}.</strong> {r.desc}
            </p>
          ))}
          {destacamentos.map(r => (
            <div key={r.nombre}>
              <h3 className={styles.titulo}>{r.nombre}</h3>
              <ul className={styles.lista}>
                {r.efectos.map(x => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      )}
    </>
  )
}

// ── Registro ─────────────────────────────────────────────────────────────────

function Registro({ partida }: { partida: Partida }) {
  const entradas = partida.bitacora
  if (entradas.length === 0) return <p className={styles.parrafo}>Aquí va quedando lo que hace cada unidad.</p>
  const grupos: { titulo: string; lista: typeof entradas }[] = []
  for (const e of entradas) {
    const titulo = `Ronda ${e.ronda} · ${(e.turnoDe ?? e.lado) === 'propio' ? 'Tu turno' : 'Turno de la IA'}${e.fase ? ` · ${FASE[e.fase]}` : ''}`
    const ultimo = grupos[grupos.length - 1]
    if (ultimo?.titulo === titulo) ultimo.lista.push(e)
    else grupos.push({ titulo, lista: [e] })
  }
  // Lo más reciente arriba.
  return (
    <>
      {grupos.reverse().map((g, i) => (
        <div key={i}>
          <h3 className={styles.titulo}>{g.titulo}</h3>
          <ul className={styles.registro}>
            {g.lista.map((e, k) => (
              <li key={k} className={e.lado === 'propio' ? styles.propia : styles.enemiga}>
                {e.resumen}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}
