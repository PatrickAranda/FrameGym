import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Membresía"
export const metadata: Metadata = { title: 'Membresía' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
