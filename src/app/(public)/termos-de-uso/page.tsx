import type { Metadata } from 'next';
import TermsContent from '@/components/legal/TermsContent';

export const metadata: Metadata = {
  title: 'Termos de Uso',
  description: 'Condições de uso do site e de compra.',
};

export default function Page() {
  return <TermsContent />;
}
