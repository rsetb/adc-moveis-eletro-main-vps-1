
'use client';

import { ReactNode, useCallback, useEffect, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ScrollButtons from "@/components/ScrollButtons";
import StoreFloatingNav from "@/components/StoreFloatingNav";
import DeliveryNoticeDialog from "@/components/DeliveryNoticeDialog";
import CookieNotice from "@/components/CookieNotice";
import { useSettings } from "@/context/SettingsContext";
import { buildWhatsAppLink } from "@/lib/whatsapp-link";

const NOTICE_KEY = 'sapiranga_notice_v5';

export default function PublicPageLayout({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const { settings, isLoading } = useSettings();

    const zones = (settings?.deliveryZones ?? []).filter(z => z.fee > 0 && (z.showInNotice ?? true));

    useEffect(() => {
        // Só abre com as configurações da loja já carregadas. Antes abria na hora,
        // com as taxas de exemplo do código, e trocava o conteúdo quando as
        // taxas reais chegavam (parecia uma janela e depois outra).
        if (isLoading) return;
        try {
            if (zones.length > 0 && !sessionStorage.getItem(NOTICE_KEY)) {
                setOpen(true);
            }
        } catch {
            // sessionStorage indisponível
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading, zones.length]);

    const handleClose = useCallback(() => {
        try { sessionStorage.setItem(NOTICE_KEY, '1'); } catch { /* ignore */ }
        setOpen(false);
    }, []);

    const whatsappLink = buildWhatsAppLink(
        settings?.storePhone,
        'Olá! Tenho uma dúvida sobre a taxa de entrega.'
    );

    return (
        <div className="flex flex-col min-h-screen">
            <a
                href="#conteudo"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-gray-900 focus:shadow-lg focus:outline focus:outline-2 focus:outline-primary"
            >
                Pular para o conteúdo
            </a>
            <Header />
            <main id="conteudo" tabIndex={-1} className="flex-grow bg-muted/40 focus:outline-none">{children}</main>
            <Footer />
            <ScrollButtons />
            <StoreFloatingNav />
            {!open && <CookieNotice />}
            {open && (
                <DeliveryNoticeDialog zones={zones} whatsappLink={whatsappLink} onClose={handleClose} />
            )}
        </div>
    );
}
