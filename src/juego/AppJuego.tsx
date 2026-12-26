import { useEffect, useState } from 'react'
import { usePartida } from '../partida/usePartida'
import { Inicio } from './Inicio'
import { Preparar } from './Preparar'
import { Jugar } from './Jugar'

// ─── App centrada en el juego ────────────────────────────────────────────────
//
// Inicio → Preparar → Jugar. La interfaz anterior vive en `?clasico` hasta que
// esta la cubra (ver design/plan-rediseno-ui.md).

/** Respeta el tema elegido en la interfaz clásica; si no hay, el del sistema. */
function aplicarTemaGuardado() {
  const tema = localStorage.getItem('wh40k-theme')
  if (tema === 'light' || tema === 'dark') document.documentElement.setAttribute('data-theme', tema)
}

export function AppJuego() {
  const { partida, puedeDeshacer, despachar } = usePartida()
  // Siempre se abre en Inicio, aunque haya partida: un toque en «Continuar» y listo.
  const [enPartida, setEnPartida] = useState(false)

  useEffect(aplicarTemaGuardado, [])

  if (!enPartida || !partida) {
    return (
      <Inicio
        partida={partida}
        onContinuar={() => setEnPartida(true)}
        onNueva={() => {
          despachar({ tipo: 'nueva' })
          setEnPartida(true)
        }}
      />
    )
  }

  if (partida.etapa === 'preparando') {
    return <Preparar partida={partida} despachar={despachar} onSalir={() => setEnPartida(false)} />
  }

  return (
    <Jugar partida={partida} puedeDeshacer={puedeDeshacer} despachar={despachar} onSalir={() => setEnPartida(false)} />
  )
}
