import type { Metadata } from 'next';
import PrivacyContent from '@/components/legal/PrivacyContent';

export const metadata: Metadata = {
  title: 'Política de Privacidade',
  description: 'Como a loja coleta, usa e protege seus dados pessoais (LGPD).',
};

export default function Page() {
  return <PrivacyContent />;
}
