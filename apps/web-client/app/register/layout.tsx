import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Crear cuenta"
export const metadata: Metadata = { title: 'Crear cuenta' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
