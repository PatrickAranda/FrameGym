import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Admin · Punto de retiro"
export const metadata: Metadata = { title: 'Admin · Punto de retiro' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
