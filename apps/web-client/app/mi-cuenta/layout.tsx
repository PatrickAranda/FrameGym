import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Mi cuenta"
export const metadata: Metadata = { title: 'Mi cuenta' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
