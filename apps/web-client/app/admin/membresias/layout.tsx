import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Admin · Membresías"
export const metadata: Metadata = { title: 'Admin · Membresías' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
