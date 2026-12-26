import type { CSSProperties } from 'react';

/**
 * Pieza mínima de skeleton. Se coloca DENTRO de los contenedores reales de
 * cada página (mismas clases del CSS Module), así el skeleton tiene el mismo
 * tamaño y forma que la vista final.
 */
interface BoneProps {
  w?: number | string;
  h?: number | string;
  r?: number | string;
  className?: string;
  style?: CSSProperties;
  circle?: boolean;
}

export default function Bone({ w = '100%', h = 12, r = 6, circle, className = '', style }: BoneProps) {
  return (
    <span
      aria-hidden="true"
      className={`fg-skeleton ${className}`}
      style={{
        display: 'block',
        width: w,
        height: h,
        borderRadius: circle ? '50%' : r,
        flexShrink: 0,
        ...style,
      }}
    />
  );
}

/** Repite un render n veces (para listas de tarjetas). */
export const times = (n: number, render: (i: number) => React.ReactNode) =>
  Array.from({ length: n }, (_, i) => render(i));
