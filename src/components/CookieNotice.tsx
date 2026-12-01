'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';

const KEY = 'cookie_notice_v1';
const ONE_YEAR = 365 * 24 * 60 * 60 * 1000;

/**
 * Aviso de cookies. O site só usa cookies/armazenamento ESSENCIAIS (login e carrinho),
 * então não há o que recusar: é um aviso informativo, não um pedido de consentimento.
 * Se no futuro entrar Google Analytics, Pixel etc., troque por um banner com
 * "Aceitar" e "Recusar" e só carregue esses scripts depois do aceite.
 */
export default function CookieNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      const seenAt = raw ? Number(raw) : 0;
      if (!seenAt || Date.now() - seenAt > ONE_YEAR) setShow(true);
    } catch {
      // armazenamento indisponível (modo privado etc.): não insiste
    }
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
    setShow(false);
  };

  return (
    <section
      aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-20 md:bottom-4 md:left-4 md:right-auto md:max-w-md z-[90] rounded-xl border bg-card text-card-foreground shadow-2xl p-4 print-hidden"
    >
      <div className="flex items-start gap-3">
        <Cookie className="h-5 w-5 mt-0.5 flex-shrink-0 text-primary" aria-hidden="true" />
        <p className="text-sm leading-relaxed">
          Usamos apenas cookies essenciais, para manter seu carrinho e seu login. Não usamos cookies de publicidade
          nem de rastreamento. Saiba mais na{' '}
          <Link href="/politica-de-cookies" className="text-primary underline font-medium">Política de Cookies</Link>.
        </p>
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={dismiss}
          className="h-10 px-5 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90"
        >
          Entendi
        </button>
      </div>
    </section>
  );
}
