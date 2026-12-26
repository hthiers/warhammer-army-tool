import { useEffect, useState } from 'react'
import { useBasePartidas, useListas, usePartida } from '../partida/usePartida'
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
  const { partida, puedeDeshacer, anterior, despachar } = usePartida()
  // Siempre se abre en Inicio, aunque haya partida: un toque en «Continuar» y listo.
  const [enPartida, setEnPartida] = useState(false)

  const listas = useListas()
  const base = useBasePartidas(partida, enPartida, despachar)

  useEffect(aplicarTemaGuardado, [])

  if (!enPartida || !partida) {
    return (
      <Inicio
        partida={partida}
        guardadas={base.guardadas}
        conexion={base.conexion}
        onAbrir={async id => {
          const pudo = await base.abrir(id)
          if (pudo) setEnPartida(true)
          return pudo
        }}
        onBorrar={base.borrar}
        onContinuar={() => setEnPartida(true)}
        onNueva={() => {
          despachar({ tipo: 'nueva' })
          setEnPartida(true)
        }}
      />
    )
  }

  if (partida.etapa === 'preparando') {
    return (
      <Preparar
        partida={partida}
        anterior={anterior}
        listas={listas}
        despachar={despachar}
        onSalir={() => setEnPartida(false)}
      />
    )
  }

  return (
    <Jugar partida={partida} puedeDeshacer={puedeDeshacer} despachar={despachar} onSalir={() => setEnPartida(false)} />
  )
}
