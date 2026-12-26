import type { Metadata } from 'next';
import LegalDocument from '@/app/components/legal/LegalDocument';

export const metadata: Metadata = {
  title: 'Términos y condiciones',
};

export default function Page() {
  return <LegalDocument slug="terminos" />;
}
