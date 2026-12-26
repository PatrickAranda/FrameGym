import type { Metadata } from 'next';
import LegalDocument from '@/app/components/legal/LegalDocument';

export const metadata: Metadata = {
  title: 'Política de privacidad',
};

export default function Page() {
  return <LegalDocument slug="privacidad" />;
}
