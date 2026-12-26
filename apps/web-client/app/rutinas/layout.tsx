import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Rutinas"
export const metadata: Metadata = { title: 'Rutinas' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
