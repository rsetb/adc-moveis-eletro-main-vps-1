'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useSettings } from '@/context/SettingsContext';
import { displayText } from '@/lib/display-text';
import type { StoreSettings } from '@/lib/types';

export const LEGAL_LAST_UPDATE = '01/12/2026';

export const LEGAL_LINKS = [
  { href: '/politica-de-privacidade', label: 'Política de Privacidade' },
  { href: '/termos-de-uso', label: 'Termos de Uso' },
  { href: '/trocas-e-devolucoes', label: 'Trocas, Devoluções e Reembolso' },
  { href: '/politica-de-cookies', label: 'Política de Cookies' },
];

export function formatCnpj(value?: string) {
  const d = String(value || '').replace(/\D/g, '');
  if (d.length !== 14) return value || '';
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Dados da empresa já formatados, a partir das Configurações da loja. */
export function useCompanyInfo() {
  const { settings } = useSettings();
  const s = settings as StoreSettings;
  const storeName = s.storeName || 'a loja';
  const address = [s.storeAddress, s.storeCity].filter(Boolean).map(v => displayText(v)).join(', ');
  return {
    storeName,
    legalName: s.companyLegalName || '',
    cnpj: formatCnpj(s.cnpj),
    address,
    phone: s.storePhone || '',
    email: s.storeEmail || '',
    privacyOfficer: s.privacyOfficer || '',
    privacyEmail: s.privacyEmail || s.storeEmail || '',
  };
}

export function CompanyBlock() {
  const c = useCompanyInfo();
  return (
    <ul className="list-none pl-0 space-y-1">
      <li><strong>Loja:</strong> {c.storeName}</li>
      {c.legalName && <li><strong>Razão social:</strong> {c.legalName}</li>}
      {c.cnpj && <li><strong>CNPJ:</strong> {c.cnpj}</li>}
      {c.address && <li><strong>Endereço:</strong> {c.address}</li>}
      {c.phone && <li><strong>Telefone/WhatsApp:</strong> {c.phone}</li>}
      {c.email && <li><strong>E-mail:</strong> {c.email}</li>}
    </ul>
  );
}

export function ContactLine() {
  const c = useCompanyInfo();
  const parts: ReactNode[] = [];
  if (c.privacyEmail) parts.push(<span key="e">pelo e-mail <strong>{c.privacyEmail}</strong></span>);
  if (c.phone) parts.push(<span key="w">pelo WhatsApp <strong>{c.phone}</strong></span>);
  if (parts.length === 0) return <>pelos canais de atendimento da loja</>;
  return <>{parts.reduce<ReactNode[]>((acc, p, i) => (i === 0 ? [p] : [...acc, ' ou ', p]), [])}</>;
}

export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="container mx-auto px-4 py-8 md:py-12">
      <article className="mx-auto max-w-3xl bg-card rounded-2xl border p-5 md:p-10 text-[15px] leading-relaxed text-foreground
        [&_h2]:text-lg [&_h2]:md:text-xl [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-3
        [&_h3]:font-semibold [&_h3]:mt-5 [&_h3]:mb-2
        [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_li]:my-1
        [&_a]:text-primary [&_a]:underline
        [&_table]:w-full [&_table]:my-4 [&_table]:text-sm [&_th]:text-left [&_th]:border-b [&_th]:py-2 [&_th]:pr-3 [&_td]:border-b [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top">
        <nav aria-label="Caminho" className="text-sm text-muted-foreground mb-4">
          <Link href="/" className="hover:text-primary">Início</Link> <span aria-hidden="true">›</span> {title}
        </nav>
        <h1 className="text-2xl md:text-3xl font-extrabold">{title}</h1>
        <p className="text-sm text-muted-foreground mt-1">Última atualização: {LEGAL_LAST_UPDATE}</p>
        {children}
        <hr className="my-8" />
        <nav aria-label="Políticas da loja">
          <ul className="!list-none !pl-0 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {LEGAL_LINKS.map(l => (
              <li key={l.href}><Link href={l.href}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      </article>
    </div>
  );
}
