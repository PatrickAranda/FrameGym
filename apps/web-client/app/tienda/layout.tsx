import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Tienda"
export const metadata: Metadata = { title: 'Tienda' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
