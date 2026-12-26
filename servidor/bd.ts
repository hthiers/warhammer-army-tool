import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'

// ─── Base de datos ───────────────────────────────────────────────────────────
//
// SQLite en un archivo (datos/warhammer.db, fuera de git). Cada fila guarda el
// documento completo en JSON más las columnas que hacen falta para listar y ordenar:
// la forma de `Partida` cambia seguido y no conviene repartirla en tablas todavía.
//
// Gana siempre la versión más nueva según `actualizada`. Borrar deja una marca con su
// fecha, para que un dispositivo atrasado no reviva lo borrado al sincronizar.

/** Cada entrada sube la base una versión. Nunca se editan: se agregan al final. */
const MIGRACIONES = [
  `CREATE TABLE listas (
     id          TEXT PRIMARY KEY,
     nombre      TEXT,
     faccion_id  TEXT,
     version     INTEGER NOT NULL,
     datos       TEXT,
     actualizada TEXT NOT NULL,
     borrada     INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE partidas (
     id          TEXT PRIMARY KEY,
     etapa       TEXT,
     version     INTEGER NOT NULL,
     datos       TEXT,
     actualizada TEXT NOT NULL,
     borrada     INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX partidas_recientes ON partidas (borrada, actualizada DESC);`,
]

export interface Documento {
  id: string
  /** ISO 8601 en UTC, así se compara como texto. */
  actualizada: string
  [campo: string]: unknown
}

export interface Borrada {
  id: string
  actualizada: string
}

export type Tabla = 'listas' | 'partidas'

/** Columna de resumen de cada tabla, además de las comunes. */
const EXTRA: Record<Tabla, (d: Documento) => Record<string, unknown>> = {
  listas: d => ({ nombre: d.nombre ?? null, faccion_id: d.faccionId ?? null }),
  partidas: d => ({ etapa: d.etapa ?? null }),
}

/** Pasar a WAL no respeta la espera normal de SQLite: si dos servidores crean la base
 *  en el mismo instante, uno recibe «database is locked». Se reintenta un momento. */
function activarWal(bd: Database.Database): void {
  const limite = Date.now() + 3000
  while (bd.pragma('journal_mode', { simple: true }) !== 'wal') {
    try {
      bd.pragma('journal_mode = WAL')
    } catch (e) {
      if ((e as { code?: string }).code !== 'SQLITE_BUSY' || Date.now() > limite) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
  }
}

export function abrirBd(archivo: string) {
  mkdirSync(dirname(archivo), { recursive: true })
  const bd = new Database(archivo)
  // WAL: dos servidores de desarrollo abiertos a la vez pueden usar el mismo archivo.
  activarWal(bd)

  bd.transaction(() => {
    const desde = bd.pragma('user_version', { simple: true }) as number
    for (const sql of MIGRACIONES.slice(desde)) bd.exec(sql)
    if (desde < MIGRACIONES.length) bd.pragma(`user_version = ${MIGRACIONES.length}`)
  }).immediate()

  function guardar(tabla: Tabla, doc: Documento, version: number): void {
    const extra = EXTRA[tabla](doc)
    const cols = ['id', ...Object.keys(extra), 'version', 'datos', 'actualizada', 'borrada']
    bd.prepare(
      `INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${cols.map(c => `@${c}`).join(', ')})
       ON CONFLICT (id) DO UPDATE SET ${cols.slice(1).map(c => `${c} = excluded.${c}`).join(', ')}
       WHERE excluded.actualizada > ${tabla}.actualizada`
    ).run({
      id: doc.id,
      ...extra,
      version,
      datos: JSON.stringify(doc),
      actualizada: doc.actualizada,
      borrada: 0,
    })
  }

  function borrar(tabla: Tabla, b: Borrada): void {
    bd.prepare(
      `INSERT INTO ${tabla} (id, version, datos, actualizada, borrada) VALUES (@id, 0, NULL, @actualizada, 1)
       ON CONFLICT (id) DO UPDATE SET datos = NULL, actualizada = excluded.actualizada, borrada = 1
       WHERE excluded.actualizada >= ${tabla}.actualizada`
    ).run({ id: b.id, actualizada: b.actualizada })
  }

  /** Guarda lo que trae el dispositivo en una sola transacción: o entra todo o nada. */
  const recibir = bd.transaction((tabla: Tabla, docs: Documento[], borradas: Borrada[], version: number) => {
    for (const d of docs) guardar(tabla, d, version)
    for (const b of borradas) borrar(tabla, b)
  })

  return {
    recibir(tabla: Tabla, docs: Documento[], borradas: Borrada[], version: number): void {
      recibir.immediate(tabla, docs, borradas, version)
    },
    /** Documentos vigentes que un cliente de esa versión entiende, el más reciente primero. */
    vigentes(tabla: Tabla, version: number): Documento[] {
      const filas = bd
        .prepare(`SELECT datos FROM ${tabla} WHERE borrada = 0 AND version <= ? ORDER BY actualizada DESC`)
        .all(version) as { datos: string }[]
      return filas.map(f => JSON.parse(f.datos))
    },
    uno(tabla: Tabla, id: string, version: number): Documento | null {
      const fila = bd
        .prepare(`SELECT datos FROM ${tabla} WHERE id = ? AND borrada = 0 AND version <= ?`)
        .get(id, version) as { datos: string } | undefined
      return fila ? JSON.parse(fila.datos) : null
    },
    borradas(tabla: Tabla): Borrada[] {
      return bd.prepare(`SELECT id, actualizada FROM ${tabla} WHERE borrada = 1`).all() as Borrada[]
    },
    cerrar(): void {
      bd.close()
    },
  }
}

export type Bd = ReturnType<typeof abrirBd>
