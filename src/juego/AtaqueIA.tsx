import { useMemo, useState } from 'react'
import type { UnidadEnMesa } from '../types/tablero'
import type { Contexto, PerfilAtaque } from '../engine/ataque'
import {
  armasDe,
  calcular,
  coberturaProbable,
  conPerdidas,
  aplicarFallos,
  danar,
  resolverDano,
  salvaTras,
  esUnica,
  motivoNoArma,
  textoDados,
  textoDano,
  tirarCantidad,
  tirarHerir,
  tirarImpactar,
  usosPorDefecto,
} from '../engine/ataque'
import { distancia } from '../engine/geometria'
import { heridasTotales } from '../engine/heridas'
import { resolverUnidad } from '../engine/informe'
import type { AccionIA } from '../partida/oponente'
import type { EstratagemaUsada } from '../partida/tipos'
import { ChipEstratagema, Recordatorio } from './ChipEstratagema'
import { Numeros } from './PanelAtaque'
import { ResultadoHeridas, plural, resumenHeridas } from './ResultadoHeridas'
import styles from './PanelAtaque.module.css'

// ─── La IA ataca ─────────────────────────────────────────────────────────────
//
// Ella tira para impactar y herir; tú tiras las salvaciones de tu unidad, con tus dados
// o en la app. Nada toca la partida hasta aplicar.

interface Tirada {
  p: PerfilAtaque
  dados: number
  impactos: number
  /** Heridas que puedes salvar, y las que no. */
  heridas: number
  devastadoras: number
  /** Dados que pasaron a otro grupo de la unidad porque el anterior cayó. */
  resto?: { dados: number; de: string; dano: number; salvadas: number }
}

interface Props {
  accion: AccionIA
  atacante: UnidadEnMesa
  blanco: UnidadEnMesa
  ctx: Contexto
  recorrido: number
  /** Estratagemas tuyas en efecto sobre tu unidad. */
  recordar: EstratagemaUsada[]
  onNoLoVe: () => void
  /** Abre tus estratagemas, antes de que tire. */
  onEstratagema: () => void
  onCerrar: (r: { blanco: UnidadEnMesa; resumen: string; unicas: string[] }) => void
}

function atacar(p: PerfilAtaque): Tirada {
  const dados = tirarCantidad(p)
  const imp = p.impacta === null ? { exitos: dados, criticos: 0 } : tirarImpactar(dados, p)
  const impactos = imp.exitos + imp.criticos * p.sostenidos
  const auto = p.letales ? imp.criticos : 0
  const her = tirarHerir(impactos - auto, p)
  const devastadoras = p.devastadoras ? her.criticos : 0
  return { p, dados, impactos, heridas: auto + her.exitos - devastadoras, devastadoras }
}

export function AtaqueIA({ accion, atacante, blanco, ctx, recorrido, recordar, onNoLoVe, onEstratagema, onCerrar }: Props) {
  const perfil = resolverUnidad(atacante)!
  const perfilBlanco = resolverUnidad(blanco)!
  const armas = armasDe(perfil, ctx.modo)
  const her = perfilBlanco.stats.HER
  const total = heridasTotales(blanco, her)
  const usos = useMemo(
    () =>
      usosPorDefecto(
        perfil,
        ctx.modo,
        armas.map((_, i) => motivoNoArma(atacante, blanco, i, ctx) === null),
        atacante.miniaturas
      ),
    [perfil, armas, atacante, blanco, ctx]
  )
  const [cobertura, setCobertura] = useState(() => ctx.modo === 'disparo' && coberturaProbable(atacante, blanco, ctx.terreno))
  const [porque, setPorque] = useState(false)
  const [penaliza, setPenaliza] = useState({ impactar: false, herir: false, fp: false })
  const [tiradas, setTiradas] = useState<Tirada[] | null>(null)
  const [i, setI] = useState(0)
  const [falladas, setFalladas] = useState<number | null>(null)
  const [perdidas, setPerdidas] = useState(0)
  const [lineas, setLineas] = useState<string[]>([])

  const perfiles = usos.flatMap((n, k) => (n > 0 ? [calcular(atacante, blanco, k, n, ctx, { cobertura, recorrido, repentino: accion.repentino, penaliza })] : []))
  const t = tiradas?.[i]

  function nota(x: Tirada, salvadas: number, d: number): string {
    return (
      `${x.p.nombre}: ${plural(x.dados, 'dado', 'dados')}, ${plural(x.impactos, 'impacto', 'impactos')}, ` +
      `${plural(x.heridas + x.devastadoras, 'herida', 'heridas')}. ${salvadas > 0 ? `Salvas ${salvadas}. ` : ''}Daño: ${d}.`
    )
  }

  /** Aplica un arma y pasa a la siguiente que te pida dados. */
  function resolver(lista: Tirada[], k: number, noSalva: number, previas: number, notas: string[]): void {
    const x = lista[k]
    const dados = x.resto?.dados ?? x.heridas
    const r = aplicarFallos(blanco, previas, dados, noSalva, x.p)
    const antes = salvaTras(blanco, previas, x.p)
    const resto = { dano: (x.resto?.dano ?? 0) + r.perdidas, salvadas: x.resto?.salvadas ?? 0 }
    if (r.restan > 0) {
      // Cayó el grupo que recibía: los dados más altos pasan al siguiente.
      const ahora = salvaTras(blanco, previas + r.perdidas, x.p)
      const sigue = lista.map((y, j) => (j === k ? { ...y, resto: { ...resto, dados: r.restan, de: ahora.nombre } } : y))
      if (ahora.salva === antes.salva) return resolver(sigue, k, noSalva - r.usados, previas + r.perdidas, notas)
      return avanzar(sigue, k, previas + r.perdidas, notas)
    }
    const d = r.perdidas + danar(blanco, previas + r.perdidas, x.devastadoras, x.p)
    const dano = resto.dano - r.perdidas + d
    avanzar(lista, k + 1, previas + d, [...notas, nota(x, resto.salvadas + dados - noSalva, dano)])
  }

  function avanzar(lista: Tirada[], k: number, previas: number, notas: string[]): void {
    // Sin heridas que salvar, o sin salvación posible, no hay nada que preguntar.
    if (k < lista.length && previas < total) {
      const dados = lista[k].resto?.dados ?? lista[k].heridas
      if (dados === 0 || salvaTras(blanco, previas, lista[k].p).salva === null) return resolver(lista, k, dados, previas, notas)
    }
    setTiradas(lista)
    setI(previas >= total ? lista.length : k)
    setFalladas(null)
    setPerdidas(previas)
    setLineas(notas)
  }

  function enLaApp(lista: Tirada[], k: number) {
    const x = lista[k]
    const d = resolverDano(blanco, perdidas, x.resto?.dados ?? x.heridas, x.devastadoras, x.p)
    avanzar(lista, k + 1, perdidas + d.perdidas, [
      ...lineas,
      nota(x, (x.resto?.salvadas ?? 0) + d.salvadas, (x.resto?.dano ?? 0) + d.perdidas),
    ])
  }
  const porSalvar = t ? (t.resto?.dados ?? t.heridas) : 0

  return (
    <aside className={styles.panel} aria-label="Ataque de la IA">
      <header className={styles.cabecera}>
        <span className={styles.enemiga}>{perfil.nombre}</span>
        <span aria-hidden>→</span>
        <span className={styles.propia}>{perfilBlanco.nombre}</span>
        <span className={styles.dato}>
          a {String(distancia(atacante, blanco)).replace('.', ',')}" · {plural(blanco.miniaturas, 'mini', 'minis')},{' '}
          {plural(total, 'herida', 'heridas')}
        </span>
      </header>

      <Recordatorio usos={recordar} />
      {!tiradas ? (
        <>
          {accion.estratagema && <ChipEstratagema e={accion.estratagema} />}
          <p className={styles.pregunta}>{accion.texto}</p>
          {perfiles.some(p => p.notas.length > 0) && (
            <p className={styles.registro}>Ya está sumado: {[...new Set(perfiles.flatMap(p => p.notas))].join(', ')}.</p>
          )}
          <ul className={styles.armas}>
            {perfiles.map(p => (
              <li key={p.indice} className={styles.arma}>
                <span className={styles.nombreArma}>
                  {p.nombre}
                  {p.usos > 1 && ` ×${p.usos}`}
                  <small>
                    {textoDados(p)} {textoDados(p) === '1' ? 'dado' : 'dados'} ·{' '}
                    {p.impacta === null ? 'impacta sola' : `impacta ${p.impacta}+`} · hiere {p.hiere}+ ·{' '}
                    {p.salva === null ? 'no puedes salvar' : `salvas con ${p.salva}+`} · daño {textoDano(p)}
                    {armas[p.indice].especial && ` · ${armas[p.indice].especial}`}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          {ctx.modo === 'disparo' && !accion.repentino && (
            <label className={styles.cobertura}>
              <input type="checkbox" checked={cobertura} onChange={e => setCobertura(e.target.checked)} />
              Tu unidad tiene cobertura (impacta con 1 más)
            </label>
          )}
          {recordar.length > 0 && (
            <div className={styles.fila}>
              {(
                [
                  ['impactar', '−1 a impactar'],
                  ['herir', '−1 a herir'],
                  ['fp', 'FP 1 peor'],
                ] as const
              ).map(([k, texto]) => (
                <label key={k} className={styles.cobertura}>
                  <input type="checkbox" checked={penaliza[k]} onChange={e => setPenaliza(v => ({ ...v, [k]: e.target.checked }))} />
                  {texto}
                </label>
              ))}
            </div>
          )}
          {porque && <p className={styles.registro}>{accion.porque}</p>}
          <div className={styles.fila}>
            <button className={styles.boton} onClick={() => setPorque(v => !v)}>
              {porque ? 'Ocultar' : '¿Por qué?'}
            </button>
            {ctx.modo === 'disparo' && (
              <button className={styles.boton} onClick={onNoLoVe}>
                En la mesa no te ve
              </button>
            )}
            <button className={styles.boton} onClick={onEstratagema}>
              Usar estratagema
            </button>
            <button className={styles.principal} onClick={() => avanzar(perfiles.map(atacar), 0, 0, [])}>
              La IA tira
            </button>
          </div>
        </>
      ) : t ? (
        <>
          <p className={styles.pregunta}>
            <small>
              {t.p.nombre}: {plural(t.dados, 'dado', 'dados')}, {plural(t.impactos, 'impacto', 'impactos')},{' '}
              {plural(t.heridas + t.devastadoras, 'herida', 'heridas')}
              {t.devastadoras > 0 && ` (${t.devastadoras} sin salvación)`}
            </small>
            {t.resto
              ? `Cayó el resto. ${plural(porSalvar, 'dado pasa', 'dados pasan')} a ${t.resto.de}: ${porSalvar === 1 ? 'el más alto' : 'los más altos'} que tiraste. Salva con ${salvaTras(blanco, perdidas, t.p).salva}+.`
              : `Tira ${plural(porSalvar, 'salvación', 'salvaciones')}: salvas con ${salvaTras(blanco, perdidas, t.p).salva}+.`}
          </p>
          <span className={styles.sub}>¿Cuántas fallaste?</span>
          <Numeros min={0} max={porSalvar} valor={falladas} onElegir={setFalladas} />
          <div className={styles.fila}>
            <button className={styles.boton} onClick={() => enLaApp(tiradas, i)}>
              Tirar en la app
            </button>
            <button
              className={styles.principal}
              disabled={falladas === null}
              onClick={() => resolver(tiradas, i, falladas!, perdidas, lineas)}
            >
              Seguir
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.pregunta}>{perdidas === 0 ? 'Tu unidad no pierde heridas.' : 'Tu unidad pierde:'}</p>
          <ResultadoHeridas blanco={blanco} perdidas={perdidas} onCambiar={setPerdidas} />
          <ul className={styles.registro}>
            {lineas.map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ul>
          <button
            className={styles.principal}
            onClick={() =>
              onCerrar({
                blanco: conPerdidas(blanco, her, perdidas),
                resumen: resumenHeridas(blanco, perdidas),
                unicas: armas.flatMap((a, k) => (esUnica(a) && usos[k] > 0 ? [`${atacante.instanciaId}:${k}`] : [])),
              })
            }
          >
            Aplicar y seguir
          </button>
        </>
      )}
    </aside>
  )
}
