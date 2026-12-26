import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Iniciar sesión"
export const metadata: Metadata = { title: 'Iniciar sesión' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
