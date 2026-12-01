import type { Metadata } from 'next';
import ReturnsContent from '@/components/legal/ReturnsContent';

export const metadata: Metadata = {
  title: 'Trocas, Devoluções e Reembolso',
  description: 'Como desistir da compra, trocar produto com defeito e receber reembolso.',
};

export default function Page() {
  return <ReturnsContent />;
}
