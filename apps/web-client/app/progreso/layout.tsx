import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Progreso"
export const metadata: Metadata = { title: 'Progreso' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
