import type { Metadata } from 'next';
import CookiesContent from '@/components/legal/CookiesContent';

export const metadata: Metadata = {
  title: 'Política de Cookies',
  description: 'Quais cookies e dados locais o site usa.',
};

export default function Page() {
  return <CookiesContent />;
}
