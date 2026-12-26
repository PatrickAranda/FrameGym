import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Completa tu perfil"
export const metadata: Metadata = { title: 'Completa tu perfil' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
