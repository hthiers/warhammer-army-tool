import { useEffect, useState } from 'react'
import {
  DISPOSITIVOS,
  TOQUE_MIN_MM,
  cargarDispositivo,
  guardarDispositivo,
  pxPorMm,
} from '../../mapa/dispositivos'
import styles from './Calibracion.module.css'

// Dibuja objetos de tamaño conocido a la densidad de la tablet de referencia.
// Ajustando el zoom de Chrome hasta que una tarjeta real calce con el rectángulo,
// el computador muestra los prototipos al tamaño físico que tendrán en la tablet.

/** Tarjeta bancaria ISO/IEC 7810 ID-1. */
const TARJETA_MM = { ancho: 85.6, alto: 53.98 }

const TAMANOS_TEXTO = [12, 14, 16, 18, 22]

function useDevicePixelRatio(): number {
  const [dpr, setDpr] = useState(window.devicePixelRatio)
  useEffect(() => {
    const actualizar = () => setDpr(window.devicePixelRatio)
    window.addEventListener('resize', actualizar)
    return () => window.removeEventListener('resize', actualizar)
  }, [])
  return dpr
}

export function Calibracion() {
  const [disp, setDisp] = useState(cargarDispositivo)
  const dpr = useDevicePixelRatio()
  const mm = pxPorMm(disp)
  const toque = TOQUE_MIN_MM * mm

  return (
    <div className={styles.pagina}>
      <a className={styles.volver} href="?proto">
        ← Prototipos
      </a>
      <h1 className={styles.titulo}>Calibración de tamaño físico</h1>

      <label className={styles.campo}>
        Tablet de referencia
        <select
          value={disp.id}
          onChange={e => {
            guardarDispositivo(e.target.value)
            setDisp(DISPOSITIVOS.find(d => d.id === e.target.value)!)
          }}
        >
          {DISPOSITIVOS.map(d => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </select>
      </label>

      <ol className={styles.pasos}>
        <li>Apoya una tarjeta bancaria (o cualquier tarjeta del mismo tamaño) sobre la pantalla.</li>
        <li>
          Ajusta el zoom de Chrome con <kbd>⌘</kbd> <kbd>−</kbd> y <kbd>⌘</kbd> <kbd>+</kbd> hasta
          que calce con el rectángulo.
        </li>
        <li>
          Ese zoom se queda guardado para este sitio: los prototipos se verán al tamaño de la
          tablet.
        </li>
      </ol>

      <div
        className={styles.tarjeta}
        style={{ width: TARJETA_MM.ancho * mm, height: TARJETA_MM.alto * mm }}
      >
        <span>85,6 × 54 mm</span>
      </div>

      <p className={styles.dato}>
        devicePixelRatio actual: <strong>{dpr.toFixed(2)}</strong>
        {' · '}ventana de <strong>{window.innerWidth} × {window.innerHeight}</strong> px CSS
        {' · '}en un Mac Retina el zoom equivale a ≈ {Math.round((dpr / 2) * 100)} %
      </p>

      <h2 className={styles.subtitulo}>Zona tocable mínima · {TOQUE_MIN_MM} mm</h2>
      <div className={styles.fila}>
        <div className={styles.toque} style={{ width: toque, height: toque }} />
        <p className={styles.nota}>
          Un dedo adulto cubre entre 8 y 10 mm. Todo lo que se toca en la mesa debería medir al
          menos esto. Equivale a {Math.round(toque)} px CSS en esta tablet.
        </p>
      </div>

      <h2 className={styles.subtitulo}>Texto a distancia de brazo</h2>
      <p className={styles.nota}>
        Aléjate unos 60 cm, como con la tablet apoyada en el borde de la mesa. ¿Desde qué tamaño
        se lee sin esfuerzo?
      </p>
      <div className={styles.textos}>
        {TAMANOS_TEXTO.map(t => (
          <p key={t} style={{ fontSize: t }}>
            {t}px · Guerreros Necrones a 7,5"
          </p>
        ))}
      </div>

      <h2 className={styles.subtitulo}>Una pulgada de la mesa, a distintas escalas</h2>
      <p className={styles.nota}>
        La escala del mapa decide cuánto mide una peana. Con la tablet vertical el mapa queda en
        ~18 px por pulgada; con la tablet horizontal y el mapa vertical, en ~12.
      </p>
      <div className={styles.escalas}>
        {[12, 16, 18, 24].map(e => (
          <div key={e} className={styles.escala}>
            <div className={styles.peana} style={{ width: e * 1.26, height: e * 1.26 }} />
            <span>
              {e} px/" · peana de 32 mm = {((e * 1.26) / mm).toFixed(1)} mm en pantalla
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
