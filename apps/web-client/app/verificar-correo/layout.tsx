import type { Metadata } from 'next';

// Título de la pestaña: el layout raíz lo convierte en "FrameGym - Verificar correo"
export const metadata: Metadata = { title: 'Verificar correo', robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
