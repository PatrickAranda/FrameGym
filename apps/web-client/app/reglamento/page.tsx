import type { Metadata } from 'next';
import LegalDocument from '@/app/components/legal/LegalDocument';

export const metadata: Metadata = {
  title: 'Reglamento interno',
};

export default function Page() {
  return <LegalDocument slug="reglamento" />;
}
