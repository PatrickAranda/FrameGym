import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Admin · Pedidos"
export const metadata: Metadata = { title: 'Admin · Pedidos' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
