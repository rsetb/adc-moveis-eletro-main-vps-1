'use client';

import Link from 'next/link';
import { MapPin, Phone, Clock, ShieldCheck, Mail } from 'lucide-react';
import { LEGAL_LINKS, formatCnpj } from './legal/LegalPage';
import { useSettings } from '@/context/SettingsContext';
import { useData } from '@/context/DataContext';
import Logo from './Logo';
import { WhatsAppIcon } from './WhatsAppIcon';
import { buildWhatsAppLink } from '@/lib/whatsapp-link';
import { displayText } from '@/lib/display-text';

export default function Footer() {
  const { settings } = useSettings();
  const { categories } = useData();

  const year = new Date().getFullYear();
  const waLink = buildWhatsAppLink(settings.storePhone);
  // Endereço + cidade, sem repetir a cidade quando ela já está no endereço
  // (ex.: os dois campos preenchidos com "Sapiranga Fortaleza-CE").
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const address = displayText(settings.storeAddress || '').trim();
  const city = displayText(settings.storeCity || '').trim();
  const fullAddress = [address, city && !norm(address).includes(norm(city)) ? city : '']
    .filter(Boolean)
    .join(', ');
  // Sem endereço (só a cidade) não há loja para achar no mapa: o título vira
  // "Onde atendemos" e o botão do Google Maps some.
  const hasStreetAddress = address !== '';
  const mapsLink = hasStreetAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`
    : null;

  return (
    <footer className="bg-card border-t print-hidden mt-8">
      <div className="container mx-auto px-4 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 text-sm text-foreground/80">
        <div className="flex flex-col gap-3">
          <div className="w-fit"><Logo /></div>
          <p className="leading-relaxed">Móveis e eletrodomésticos com crediário próprio e entrega da loja.</p>
          <Link href="/politica-de-privacidade" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Seus dados protegidos conforme a LGPD
          </Link>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="font-bold text-foreground">Atendimento</h3>
          {waLink && (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-primary">
              <WhatsAppIcon className="h-4 w-4 text-green-700" /> WhatsApp {settings.storePhone}
            </a>
          )}
          {settings.storePhone && (
            <a href={`tel:${settings.storePhone.replace(/\D/g, '')}`} className="flex items-center gap-2 hover:text-primary">
              <Phone className="h-4 w-4 text-primary" /> {settings.storePhone}
            </a>
          )}
          {settings.storeEmail && (
            <a href={`mailto:${settings.storeEmail}`} className="flex items-center gap-2 hover:text-primary break-all">
              <Mail className="h-4 w-4 text-primary flex-shrink-0" aria-hidden="true" /> {settings.storeEmail}
            </a>
          )}
          {settings.commercialHourStart && settings.commercialHourEnd && (
            <span className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" /> Seg–Sex: {settings.commercialHourStart} às {settings.commercialHourEnd}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="font-bold text-foreground">{hasStreetAddress ? 'Loja física' : 'Onde atendemos'}</h3>
          {fullAddress && (
            <span className="flex items-start gap-2">
              <MapPin className="h-4 w-4 mt-0.5 text-primary flex-shrink-0" /> {fullAddress}
            </span>
          )}
          {mapsLink && (
            <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="text-primary font-semibold hover:underline">
              Ver no Google Maps →
            </a>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-bold text-foreground">Institucional</h3>
          <ul className="flex flex-col gap-1.5">
            {LEGAL_LINKS.map(l => (
              <li key={l.href}><Link href={l.href} className="hover:text-primary">{l.label}</Link></li>
            ))}
            <li><Link href="/area-cliente/login" className="hover:text-primary">Área do Cliente</Link></li>
          </ul>
        </div>

        {categories.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="font-bold text-foreground">Departamentos</h3>
            <ul className="flex flex-col gap-1.5">
              {categories.slice(0, 6).map(cat => (
                <li key={cat.id}>
                  <Link href={`/?cat=${encodeURIComponent(cat.name)}#catalog`} className="capitalize hover:text-primary">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="bg-blue-900 text-blue-100 text-xs text-center px-4 py-3 pb-20 md:pb-3 space-y-1">
        <p>
          {settings.companyLegalName || settings.storeName || 'Catálogo Pro'}
          {settings.cnpj ? ` · CNPJ ${formatCnpj(settings.cnpj)}` : ''}
          {fullAddress ? ` · ${fullAddress}` : ''}
        </p>
        <p>© {year} {settings.storeName || 'Catálogo Pro'}. Todos os direitos reservados.</p>
      </div>
    </footer>
  );
}
