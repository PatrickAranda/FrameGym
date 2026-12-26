'use client';

import { useEffect, useState } from 'react';

/** Anima un número desde 0 hasta `target` (ease-out). */
export default function useCountUp(target: number | null, duration = 1100, decimals = 0) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (target === null) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = reduce ? 1 : Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  const f = Math.pow(10, decimals);
  return Math.round(value * f) / f;
}
