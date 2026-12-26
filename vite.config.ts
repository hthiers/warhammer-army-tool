import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { pluginApi } from './servidor/plugin'

export default defineConfig({
  plugins: [react(), viteSingleFile(), pluginApi()],
  base: './',
  // La base de datos cambia a cada rato: que no la vigile como si fuera código.
  server: { watch: { ignored: ['**/datos/**'] } },
  build: {
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
  },
})
