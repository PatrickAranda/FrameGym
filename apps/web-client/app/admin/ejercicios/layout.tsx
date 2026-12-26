import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Admin · WikiMuscle"
export const metadata: Metadata = { title: 'Admin · WikiMuscle' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
