/** Íconos en SVG: los glifos Unicode (⛶) no existen en todas las fuentes y la Fire
 *  HD 8 los dibujaba como un cuadrado negro. */
export const TRAZOS = {
  volver: 'M15 5l-7 7 7 7',
  deshacer: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  leyenda: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  encuadrar: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  expandir: 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5M3 3l6 6M21 3l-6 6M3 21l6-6M21 21l-6-6',
  contraer: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
  consultar: 'M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14',
  cerrar: 'M6 6l12 12M18 6L6 18',
}

export function Icono({ d }: { d: string }) {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  )
}
