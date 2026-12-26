import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Admin · Usuarios"
export const metadata: Metadata = { title: 'Admin · Usuarios' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
