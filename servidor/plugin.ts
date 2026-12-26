import { resolve } from 'node:path'
import type { Connect, Plugin } from 'vite'
import type { Server } from 'node:http'

/** Sirve la API desde el mismo `npm run dev` (y `preview`): misma dirección, sin otro
 *  proceso que levantar. `WH40K_BD` permite usar otro archivo, p. ej. para probar. */
export function pluginApi(): Plugin {
  const montar = async (middlewares: Connect.Server, http: Pick<Server, 'on'> | null, raiz: string) => {
    // Se importa aquí para que `vite build` no cargue el módulo nativo.
    const [{ abrirBd }, { atender }] = await Promise.all([import('./bd'), import('./api')])
    const bd = abrirBd(resolve(raiz, process.env.WH40K_BD ?? 'datos/warhammer.db'))
    http?.on('close', () => bd.cerrar())
    middlewares.use((req, res, next) => {
      if (req.url?.startsWith('/api/')) void atender(bd, req, res)
      else next()
    })
  }
  return {
    name: 'wh40k-api',
    configureServer: s => montar(s.middlewares, s.httpServer as Server | null, s.config.root),
    configurePreviewServer: s => montar(s.middlewares, s.httpServer as Server, s.config.root),
  }
}
