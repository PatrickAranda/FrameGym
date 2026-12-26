'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { applyArea, applyTheme, getArea, getPreferredTheme } from './themeCore';

/** Reaplica el tema y la zona (admin / staff / socio) al navegar. */
export default function ThemeSync() {
  const pathname = usePathname();
  useEffect(() => {
    applyTheme(getPreferredTheme());
    applyArea(getArea(pathname));
  }, [pathname]);
  return null;
}
