import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Los prototipos de la etapa 0 se cargan aparte para no engordar el bundle de la app.
const Prototipos = lazy(() =>
  import('./prototipos/Prototipos').then(m => ({ default: m.Prototipos }))
)

const proto = new URLSearchParams(window.location.search).get('proto')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {proto !== null ? (
      <Suspense fallback={null}>
        <Prototipos nombre={proto} />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>
)
