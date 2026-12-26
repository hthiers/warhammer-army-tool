import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Bd, Borrada, Documento, Tabla } from './bd'

// ─── API ─────────────────────────────────────────────────────────────────────
//
//   POST /api/listas/sincronizar    {version, documentos, borradas}
//   POST /api/partidas/sincronizar  igual; responde solo los resúmenes
//   GET  /api/partidas/:id?version= la partida completa
//
// Un solo camino para subir y bajar: el dispositivo manda lo que tiene pendiente y
// recibe cómo quedó todo. Repetir la misma llamada no cambia nada, así que reintentar
// tras perder la conexión es seguro.
//
// Sin cuentas ni contraseñas: es para la red de tu casa. Antes de publicarla en
// internet hay que agregar usuarios.

const MAX_BYTES = 8 * 1024 * 1024

class ErrorPedido extends Error {
  constructor(
    readonly estado: number,
    mensaje: string
  ) {
    super(mensaje)
  }
}

async function leerJson(req: IncomingMessage): Promise<unknown> {
  // Exigir JSON impide que otra página web mande datos con un formulario común.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ErrorPedido(415, 'Se espera JSON')
  const trozos: Buffer[] = []
  let total = 0
  for await (const t of req) {
    total += (t as Buffer).length
    if (total > MAX_BYTES) throw new ErrorPedido(413, 'Demasiado grande')
    trozos.push(t as Buffer)
  }
  try {
    return JSON.parse(Buffer.concat(trozos).toString('utf8'))
  } catch {
    throw new ErrorPedido(400, 'JSON inválido')
  }
}

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

function esMarca(x: unknown): x is Borrada {
  const d = x as Borrada | null
  return (
    typeof d === 'object' &&
    d !== null &&
    typeof d.id === 'string' &&
    d.id.length > 0 &&
    d.id.length <= 100 &&
    typeof d.actualizada === 'string' &&
    FECHA_ISO.test(d.actualizada)
  )
}

function leerVersion(x: unknown): number {
  const n = Number(x)
  if (!Number.isInteger(n) || n < 1) throw new ErrorPedido(400, 'Falta la versión')
  return n
}

/** Para listar partidas sobran la mesa y la bitácora, que son casi todo el peso. */
function resumen(d: Documento): Documento {
  const { mesa: _mesa, bitacora: _bitacora, oponente: _oponente, ...resto } = d
  return resto
}

export async function atender(bd: Bd, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const responder = (estado: number, cuerpo: unknown) => {
    res.statusCode = estado
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(cuerpo))
  }
  try {
    const url = new URL(req.url ?? '/', 'http://local')
    const [, tablaCruda, resto, ...sobra] = url.pathname.split('/').filter(Boolean)
    if ((tablaCruda !== 'listas' && tablaCruda !== 'partidas') || !resto || sobra.length > 0) {
      throw new ErrorPedido(404, 'No existe')
    }
    const tabla: Tabla = tablaCruda

    if (req.method === 'POST' && resto === 'sincronizar') {
      const cuerpo = (await leerJson(req)) as Record<string, unknown> | null
      const version = leerVersion(cuerpo?.version)
      const documentos = cuerpo?.documentos
      const borradas = cuerpo?.borradas
      if (!Array.isArray(documentos) || !Array.isArray(borradas) || ![...documentos, ...borradas].every(esMarca)) {
        throw new ErrorPedido(400, 'Datos inválidos')
      }
      bd.recibir(tabla, documentos as Documento[], borradas, version)
      const vigentes = bd.vigentes(tabla, version)
      responder(200, {
        documentos: tabla === 'partidas' ? vigentes.map(resumen) : vigentes,
        borradas: bd.borradas(tabla),
      })
      return
    }
    if (req.method === 'GET') {
      const doc = bd.uno(tabla, decodeURIComponent(resto), leerVersion(url.searchParams.get('version')))
      if (!doc) throw new ErrorPedido(404, 'No existe')
      responder(200, doc)
      return
    }
    throw new ErrorPedido(405, 'Método no permitido')
  } catch (e) {
    if (e instanceof ErrorPedido) responder(e.estado, { error: e.message })
    else {
      console.error('[api]', e)
      responder(500, { error: 'Error del servidor' })
    }
  }
}
