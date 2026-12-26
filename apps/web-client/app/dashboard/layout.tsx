import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Inicio"
export const metadata: Metadata = { title: 'Inicio' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
