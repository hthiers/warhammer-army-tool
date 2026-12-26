import { useMemo, useState } from 'react'
import type { UnidadEnMesa } from '../types/tablero'
import type { Contexto, PerfilAtaque, Tirada } from '../engine/ataque'
import {
  armasDe,
  calcular,
  coberturaProbable,
  conPerdidas,
  esGrande,
  motivoNoArma,
  resolverDano,
  textoDados,
  tirarCantidad,
  tirarHerir,
  tirarImpactar,
  tirarRiesgo,
  topeDeArma,
  usosPorDefecto,
} from '../engine/ataque'
import { heridasTotales } from '../engine/heridas'
import { distancia } from '../engine/geometria'
import { resolverUnidad } from '../engine/informe'
import styles from './PanelAtaque.module.css'

// ─── Resolver un ataque ──────────────────────────────────────────────────────
//
// Tres momentos: elegir armas, tirar (con tus dados o en la app) y confirmar heridas y
// bajas. La IA tira sus salvaciones. Nada toca la partida hasta cerrar el ataque.

export interface ResultadoAtaque {
  blanco: UnidadEnMesa
  atacante: UnidadEnMesa
  usos: number[]
  resumen: string
  /** Quedan armas y el jugador quiere otro blanco. */
  seguir: boolean
}

interface Props {
  atacante: UnidadEnMesa
  blanco: UnidadEnMesa
  ctx: Contexto
  recorrido: number
  /** Miniaturas que ya atacaron con cada arma, a otros blancos. */
  usadas: number[]
  /** Lo que usó la última vez, para no volver a elegirlo. */
  recordadas?: number[]
  onCambiarBlanco: () => void
  onCerrar: (r: ResultadoAtaque) => void
}

type Paso = 'cantidad' | 'impactar' | 'herir' | 'riesgo'
interface Cursor {
  i: number
  paso: Paso
  /** Dados que se tiran en este paso. */
  n: number
  /** Dados de ataque e impactos, para el registro. */
  dados: number
  impactos: number
  /** Heridas automáticas de [IMPACTOS LETALES]. */
  auto: number
}
interface Acumulado {
  lineas: string[]
  perdidas: number
  riesgo: number
}

const NADA: Acumulado = { lineas: [], perdidas: 0, riesgo: 0 }
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function PanelAtaque({ atacante, blanco, ctx, recorrido, usadas, recordadas, onCambiarBlanco, onCerrar }: Props) {
  const perfil = resolverUnidad(atacante)!
  const perfilBlanco = resolverUnidad(blanco)!
  const armas = armasDe(perfil, ctx.modo)
  const her = perfilBlanco.stats.HER
  const motivos = useMemo(() => armas.map((_, i) => motivoNoArma(atacante, blanco, i, ctx)), [armas, atacante, blanco, ctx])

  const previas = armas.map((_, i) => usadas[i] ?? 0)
  const tope = (i: number, usos: number[]) =>
    motivos[i]
      ? 0
      : Math.max(0, topeDeArma(perfil, ctx.modo, i, usos.map((n, j) => n + previas[j]), atacante.miniaturas) - previas[i])

  const [usos, setUsos] = useState<number[]>(() => {
    const quiere = recordadas ?? usosPorDefecto(perfil, ctx.modo, motivos.map(m => m === null), atacante.miniaturas)
    const r = armas.map(() => 0)
    armas.forEach((_, i) => (r[i] = Math.min(Math.max(0, (quiere[i] ?? 0) - previas[i]), tope(i, r))))
    return r
  })
  const [cobertura, setCobertura] = useState(() => ctx.modo === 'disparo' && coberturaProbable(blanco, ctx.terreno))
  const [cursor, setCursor] = useState<Cursor | null>(null)
  const [acum, setAcum] = useState<Acumulado>(NADA)
  const [final, setFinal] = useState(false)

  const perfiles = usos.flatMap((n, i) => (n > 0 ? [calcular(atacante, blanco, i, n, ctx, { cobertura, recorrido })] : []))
  const total = heridasTotales(blanco, her)

  // ── Secuencia ───────────────────────────────────────────────────────────────
  // `todo`: la app tira sola hasta el final. Si no, cada paso espera respuesta.
  function pedir(c: Cursor, a: Acumulado, todo: boolean) {
    if (todo) return responder(c, enLaApp(c), a, true)
    setAcum(a)
    setCursor(c)
  }

  function enLaApp(c: Cursor): Tirada {
    const p = perfiles[c.i]
    if (c.paso === 'cantidad') return { exitos: tirarCantidad(p), criticos: 0 }
    if (c.paso === 'impactar') return tirarImpactar(c.n, p)
    if (c.paso === 'herir') return tirarHerir(c.n, p)
    return { exitos: tirarRiesgo(c.n), criticos: 0 }
  }

  function empezarArma(i: number, a: Acumulado, todo: boolean) {
    const base: Cursor = { i, paso: 'cantidad', n: 0, dados: 0, impactos: 0, auto: 0 }
    if (i >= perfiles.length || a.perdidas >= total) {
      const conRiesgo = perfiles.filter(p => p.riesgo).reduce((s, p) => s + p.usos, 0)
      if (conRiesgo > 0) return pedir({ ...base, i: 0, paso: 'riesgo', n: conRiesgo }, a, todo)
      return terminar(a)
    }
    const p = perfiles[i]
    if (p.azar) return pedir({ ...base, n: p.azar.n }, a, todo)
    aImpactar(i, p.fijos, a, todo)
  }

  function aImpactar(i: number, dados: number, a: Acumulado, todo: boolean) {
    const c: Cursor = { i, paso: 'impactar', n: dados, dados, impactos: 0, auto: 0 }
    if (perfiles[i].impacta === null) return aHerir(c, { exitos: dados, criticos: 0 }, a, todo)
    pedir(c, a, todo)
  }

  function aHerir(c: Cursor, r: Tirada, a: Acumulado, todo: boolean) {
    const p = perfiles[c.i]
    const impactos = r.exitos + r.criticos * p.sostenidos
    const auto = p.letales ? r.criticos : 0
    const sig: Cursor = { ...c, paso: 'herir', n: impactos - auto, impactos, auto }
    if (sig.n === 0) return aDano(sig, { exitos: 0, criticos: 0 }, a, todo)
    pedir(sig, a, todo)
  }

  function aDano(c: Cursor, r: Tirada, a: Acumulado, todo: boolean) {
    const p = perfiles[c.i]
    const devastadoras = p.devastadoras ? r.criticos : 0
    const normales = c.auto + r.exitos - devastadoras
    const d = resolverDano(blanco, a.perdidas, normales, devastadoras, p)
    const salvas =
      normales === 0
        ? ''
        : p.salva === null
          ? ' La IA no puede salvar.'
          : ` La IA salva ${d.salvadas} con ${p.salva}+ (sacó ${d.salvaciones.join(', ')}).`
    const linea =
      `${p.nombre}: ${plural(c.dados, 'dado', 'dados')}, ${plural(c.impactos, 'impacto', 'impactos')}, ` +
      `${plural(c.auto + r.exitos, 'herida', 'heridas')}.${salvas}` +
      `${devastadoras ? ` ${plural(devastadoras, 'devastadora', 'devastadoras')}, sin salvación.` : ''} Daño: ${d.perdidas}.`
    empezarArma(c.i + 1, { ...a, lineas: [...a.lineas, linea], perdidas: a.perdidas + d.perdidas }, todo)
  }

  function responder(c: Cursor, r: Tirada, a: Acumulado, todo: boolean) {
    if (c.paso === 'cantidad') return aImpactar(c.i, r.exitos, a, todo)
    if (c.paso === 'impactar') return aHerir(c, r, a, todo)
    if (c.paso === 'herir') return aDano(c, r, a, todo)
    const sufre = r.exitos * (esGrande(perfil) ? 3 : 1)
    terminar({
      ...a,
      riesgo: sufre,
      lineas: [...a.lineas, `De Riesgo: ${sufre ? `tu unidad pierde ${plural(sufre, 'herida', 'heridas')}` : 'sin daño para tu unidad'}.`],
    })
  }

  function terminar(a: Acumulado) {
    setAcum(a)
    setCursor(null)
    setFinal(true)
  }

  function reiniciar() {
    setAcum(NADA)
    setCursor(null)
    setFinal(false)
  }

  // ── Cierre ──────────────────────────────────────────────────────────────────
  const despues = conPerdidas(blanco, her, acum.perdidas)
  const bajas = blanco.miniaturas - despues.miniaturas
  const corregir = (n: number) => setAcum(a => ({ ...a, perdidas: Math.min(total, Math.max(0, a.perdidas + n)) }))
  const quedanArmas = armas.some((_, i) => !motivos[i] && tope(i, usos) - usos[i] > 0)
  const verbo = ctx.modo === 'disparo' ? 'disparo' : 'combate'

  function cerrar(seguir: boolean) {
    const que =
      acum.perdidas === 0
        ? 'sin heridas'
        : despues.miniaturas === 0
          ? 'destruida'
          : `${plural(acum.perdidas, 'herida', 'heridas')}, ${plural(bajas, 'baja', 'bajas')}`
    onCerrar({
      blanco: despues,
      atacante: conPerdidas(atacante, perfil.stats.HER, acum.riesgo),
      usos: usos.map((n, i) => n + previas[i]),
      resumen: `${perfilBlanco.nombre}: ${que}`,
      seguir,
    })
  }

  return (
    <aside className={styles.panel} aria-label="Ataque">
      <header className={styles.cabecera}>
        <span className={styles.propia}>{perfil.nombre}</span>
        <span aria-hidden>→</span>
        <span className={styles.enemiga}>{perfilBlanco.nombre}</span>
        <span className={styles.dato}>
          a {distancia(atacante, blanco)}" · {plural(blanco.miniaturas, 'mini', 'minis')}, {plural(total, 'herida', 'heridas')}
        </span>
      </header>

      {final ? (
        <>
          <p className={styles.pregunta}>
            {acum.lineas.length > 0 ? 'Revisa el resultado y cierra.' : `¿Cuántas heridas perdió ${perfilBlanco.nombre}?`}
          </p>
          <div className={styles.resultado}>
            <div className={styles.cifra}>
              <strong>{acum.perdidas}</strong>
              {acum.perdidas === 1 ? 'herida' : 'heridas'}
            </div>
            <div className={styles.cifra}>
              <strong>{bajas}</strong>
              {bajas === 1 ? 'baja' : 'bajas'}
            </div>
            <div className={styles.queda}>
              {despues.miniaturas === 0
                ? 'Destruida: retira la unidad de la mesa.'
                : `Quedan ${plural(despues.miniaturas, 'mini', 'minis')}${
                    her > 1 && (despues.heridasRestantes ?? her) < her ? `, una con ${plural(despues.heridasRestantes!, 'herida', 'heridas')}` : ''
                  }.`}
            </div>
          </div>
          <div className={styles.fila}>
            <button className={styles.boton} onClick={() => corregir(-1)} disabled={acum.perdidas === 0}>
              −1 herida
            </button>
            <button className={styles.boton} onClick={() => corregir(1)} disabled={acum.perdidas >= total}>
              +1 herida
            </button>
            {her > 1 && (
              <button
                className={styles.boton}
                onClick={() => corregir(despues.heridasRestantes ?? her)}
                disabled={acum.perdidas >= total}
              >
                +1 baja
              </button>
            )}
          </div>
          {acum.lineas.length > 0 && (
            <ul className={styles.registro}>
              {acum.lineas.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          )}
          <div className={styles.fila}>
            {acum.lineas.length === 0 && (
              <button className={styles.boton} onClick={reiniciar}>
                Volver
              </button>
            )}
            {quedanArmas && (
              <button className={styles.boton} onClick={() => cerrar(true)}>
                Aplicar y elegir otro blanco
              </button>
            )}
            <button className={styles.principal} onClick={() => cerrar(false)}>
              Aplicar y cerrar {verbo}
            </button>
          </div>
        </>
      ) : cursor ? (
        <PasoDados
          key={`${cursor.i}-${cursor.paso}`}
          cursor={cursor}
          p={perfiles[cursor.i]}
          onResultado={r => responder(cursor, r, acum, false)}
          onApp={() => responder(cursor, enLaApp(cursor), acum, false)}
          onReiniciar={reiniciar}
        />
      ) : (
        <>
          <p className={styles.pregunta}>¿Cuántas miniaturas atacan con cada arma?</p>
          <ul className={styles.armas}>
            {armas.map((arma, i) => {
              if (motivos[i]) {
                return (
                  <li key={i} className={styles.armaNo}>
                    {arma.nombre} <span>{motivos[i]}</span>
                  </li>
                )
              }
              const p = calcular(atacante, blanco, i, Math.max(1, usos[i]), ctx, { cobertura, recorrido })
              const cambiar = (n: number) => setUsos(v => v.map((x, j) => (j === i ? x + n : x)))
              return (
                <li key={i} className={styles.arma}>
                  <span className={styles.nombreArma}>
                    {arma.nombre}
                    <small>
                      {usos[i] > 0 && `${textoDados(p)} ${textoDados(p) === '1' ? 'dado' : 'dados'} · `}
                      {p.impacta === null ? 'impacta sola' : `impacta ${p.impacta}+`} · hiere {p.hiere}+ ·{' '}
                      {p.salva === null ? 'sin salvación' : `salva ${p.salva}+`} · daño {arma.D}
                      {arma.especial && ` · ${arma.especial}`}
                    </small>
                  </span>
                  <button className={styles.paso} onClick={() => cambiar(-1)} disabled={usos[i] === 0} aria-label={`Menos: ${arma.nombre}`}>
                    −
                  </button>
                  <span className={styles.cuenta}>{usos[i]}</span>
                  <button
                    className={styles.paso}
                    onClick={() => cambiar(1)}
                    disabled={usos[i] >= tope(i, usos)}
                    aria-label={`Más: ${arma.nombre}`}
                  >
                    +
                  </button>
                </li>
              )
            })}
          </ul>
          {ctx.modo === 'disparo' && (
            <label className={styles.cobertura}>
              <input type="checkbox" checked={cobertura} onChange={e => setCobertura(e.target.checked)} />
              El blanco tiene cobertura (impactas con 1 más)
            </label>
          )}
          <div className={styles.fila}>
            <button className={styles.principal} disabled={perfiles.length === 0} onClick={() => empezarArma(0, NADA, false)}>
              Con mis dados
            </button>
            <button className={styles.principal} disabled={perfiles.length === 0} onClick={() => empezarArma(0, NADA, true)}>
              Tirar todo en la app
            </button>
          </div>
          <div className={styles.fila}>
            <button className={styles.boton} onClick={onCambiarBlanco}>
              Cambiar blanco
            </button>
            <button className={styles.boton} disabled={perfiles.length === 0} onClick={() => terminar(NADA)}>
              Solo anotar heridas
            </button>
          </div>
        </>
      )}
    </aside>
  )
}

/** Un paso con dados físicos: dice qué tirar y pide cuántos resultaron. */
function PasoDados(props: {
  cursor: Cursor
  p: PerfilAtaque
  onResultado: (r: Tirada) => void
  onApp: () => void
  onReiniciar: () => void
}) {
  const { cursor: c, p, onResultado, onApp, onReiniciar } = props
  const [exitos, setExitos] = useState<number | null>(null)
  const [criticos, setCriticos] = useState<number | null>(null)

  const dados = plural(c.n, 'dado', 'dados')
  const texto: Record<Paso, { tira: string; pregunta: string }> = {
    cantidad: {
      tira: `Tira ${c.n}D${p.azar?.caras}${p.fijos ? ` y suma ${p.fijos}` : ''}: son tus dados de ataque.`,
      pregunta: '¿Cuántos en total?',
    },
    impactar: { tira: `Tira ${dados}: impactas con ${p.impacta}+.`, pregunta: '¿Cuántos impactaron?' },
    herir: {
      tira:
        `Tira ${dados}: hieres con ${p.hiere}+.${p.repiteHerir ? ' Repite una vez los que fallen.' : ''}` +
        `${c.auto ? ` Otras ${c.auto} ya hieren por Impactos Letales.` : ''}`,
      pregunta: '¿Cuántos hirieron?',
    },
    riesgo: { tira: `Arma De Riesgo: tira ${dados}.`, pregunta: '¿Cuántos sacaron 1 o 2?' },
  }
  const min = c.paso === 'cantidad' ? p.fijos + c.n : 0
  const max = c.paso === 'cantidad' ? p.fijos + c.n * (p.azar?.caras ?? 0) : c.n
  const pideCriticos =
    (c.paso === 'impactar' && (p.letales || p.sostenidos > 0)) || (c.paso === 'herir' && p.devastadoras)
  const faltaCritico = pideCriticos && !!exitos && criticos === null

  return (
    <>
      <p className={styles.pregunta}>
        {c.paso !== 'riesgo' && <small>{p.nombre}</small>}
        {texto[c.paso].tira}
      </p>
      <span className={styles.sub}>{texto[c.paso].pregunta}</span>
      <Numeros
        min={min}
        max={max}
        valor={exitos}
        onElegir={n => {
          setExitos(n)
          setCriticos(null)
        }}
      />
      {pideCriticos && !!exitos && (
        <>
          <span className={styles.sub}>
            De esos, ¿cuántos fueron {c.paso === 'herir' && p.critica < 6 ? `${p.critica} o más` : '6'}?
          </span>
          <Numeros min={0} max={exitos} valor={criticos} onElegir={setCriticos} />
        </>
      )}
      <div className={styles.fila}>
        <button className={styles.boton} onClick={onReiniciar}>
          Volver
        </button>
        <button className={styles.boton} onClick={onApp}>
          Tirar en la app
        </button>
        <button
          className={styles.principal}
          disabled={exitos === null || faltaCritico}
          onClick={() => onResultado({ exitos: exitos!, criticos: criticos ?? 0 })}
        >
          Seguir
        </button>
      </div>
    </>
  )
}

function Numeros(props: { min: number; max: number; valor: number | null; onElegir: (n: number) => void }) {
  const { min, max, valor, onElegir } = props
  return (
    <div className={styles.numeros}>
      {Array.from({ length: max - min + 1 }, (_, i) => min + i).map(n => (
        <button key={n} className={n === valor ? styles.numeroSel : styles.numero} aria-pressed={n === valor} onClick={() => onElegir(n)}>
          {n}
        </button>
      ))}
    </div>
  )
}
