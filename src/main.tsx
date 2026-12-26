import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { AppJuego } from './juego/AppJuego'
import './index.css'

// Los prototipos de la etapa 0 se cargan aparte para no engordar el bundle de la app.
const Prototipos = lazy(() =>
  import('./prototipos/Prototipos').then(m => ({ default: m.Prototipos }))
)

const parametros = new URLSearchParams(window.location.search)
const proto = parametros.get('proto')
// La interfaz anterior queda en ?clasico mientras la nueva no la cubra.
const clasico = parametros.has('clasico')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {proto !== null ? (
      <Suspense fallback={null}>
        <Prototipos nombre={proto} />
      </Suspense>
    ) : clasico ? (
      <App />
    ) : (
      <AppJuego />
    )}
  </React.StrictMode>
)
