import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Staff"
export const metadata: Metadata = { title: 'Staff' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
