import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Soporte"
export const metadata: Metadata = { title: 'Soporte' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
