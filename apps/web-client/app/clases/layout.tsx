import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Clases"
export const metadata: Metadata = { title: 'Clases' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
