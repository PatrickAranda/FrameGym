import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Comunidad"
export const metadata: Metadata = { title: 'Comunidad' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
