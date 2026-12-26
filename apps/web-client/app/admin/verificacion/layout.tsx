import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Admin · Verificación"
export const metadata: Metadata = { title: 'Admin · Verificación' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
