import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - NutriGuía"
export const metadata: Metadata = { title: 'NutriGuía' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
