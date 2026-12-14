import type { MedidasMesa, Punto, Rol } from '../../types/tablero'

// ─── Vista de la mesa en la pantalla ─────────────────────────────────────────
//
// La mesa vive en sus coordenadas (pulgadas, origen abajo a la izquierda, y
// hacia arriba, el defensor en y = 0). La pantalla es una tablet vertical con tu
// borde siempre abajo. Esta vista traduce entre ambas con un giro de 0, 90, 180
// o 270° y no depende de las medidas de una mesa en particular: una misión de
// otro tamaño solo trae otras `MedidasMesa`.
//
// Se transforman puntos, no se aplica un `transform` al SVG, para que los textos
// queden siempre derechos.

/** Giro en sentido horario de la mesa en la pantalla, desde la orientación oficial. */
export type Giro = 0 | 90 | 180 | 270

export interface VistaMesa {
  giro: Giro
  /** Caja del SVG en pulgadas, ya girada: es el `viewBox` y su proporción. */
  ancho: number
  alto: number
  aSvg: (p: Punto) => Punto
  aMesa: (p: Punto) => Punto
}

/**
 * Tu borde abajo: si eres el atacante (borde superior en la orientación oficial)
 * se gira 180°. Si la mesa es más ancha que alta, se gira 90° más para que su lado
 * largo siga el de la pantalla vertical; tu borde queda entonces a la izquierda.
 */
export function giroPara(medidas: MedidasMesa, rolPropio: Rol): Giro {
  const base = rolPropio === 'atacante' ? 180 : 0
  const extra = medidas.ancho > medidas.alto ? 90 : 0
  return ((base + extra) % 360) as Giro
}

export function crearVista(medidas: MedidasMesa, giro: Giro): VistaMesa {
  const { ancho: W, alto: H } = medidas
  // Primero a SVG sin girar (y hacia abajo), luego el giro dentro de la caja.
  const base = (p: Punto): Punto => ({ x: p.x, y: H - p.y })
  const desdeBase = (b: Punto): Punto => ({ x: b.x, y: H - b.y })
  const girar: Record<Giro, (b: Punto) => Punto> = {
    0: b => b,
    90: b => ({ x: H - b.y, y: b.x }),
    180: b => ({ x: W - b.x, y: H - b.y }),
    270: b => ({ x: b.y, y: W - b.x }),
  }
  const desgirar: Record<Giro, (s: Punto) => Punto> = {
    0: s => s,
    90: s => ({ x: s.y, y: H - s.x }),
    180: s => ({ x: W - s.x, y: H - s.y }),
    270: s => ({ x: W - s.y, y: s.x }),
  }
  const tumbada = giro === 90 || giro === 270
  return {
    giro,
    ancho: tumbada ? H : W,
    alto: tumbada ? W : H,
    aSvg: p => girar[giro](base(p)),
    aMesa: s => desdeBase(desgirar[giro](s)),
  }
}
