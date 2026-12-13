'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { getRecentRequestDecisionsAction, type RequestDecision } from '@/app/actions/admin/pending-orders';
import { useAuth } from '@/context/AuthContext';
import { useRealtimeUpdates } from '@/hooks/useRealtimeUpdates';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

const STORAGE_KEY = 'dismissedRequestDecisions';
const ROLE_LABELS: Record<string, string> = {
    admin: 'Administrador',
    gerente: 'Gerente',
    vendedor: 'Vendedor',
    vendedor_externo: 'Vendedor Externo',
    vendedor_cobranca: 'Vendedor Cobrança',
};

function titleOf(d: RequestDecision) {
    const who = d.userName || 'Alguém da equipe';
    const role = d.userRole ? ` (${ROLE_LABELS[d.userRole] ?? d.userRole})` : '';
    return `${who}${role} ${d.kind === 'accepted' ? 'aceitou' : 'recusou'} uma solicitação do site`;
}

/**
 * Avisa o admin e o gerente quando alguém aceita ou recusa uma solicitação do
 * site: um aviso rápido na hora e um cartão no topo do painel (últimas 24 h)
 * que fica até ser dispensado. As próprias decisões não geram aviso.
 */
export function RequestDecisionAlerts() {
    const { user } = useAuth();
    const { toast } = useToast();
    const isWatcher = user?.role === 'admin' || user?.role === 'gerente';

    const [decisions, setDecisions] = useState<RequestDecision[]>([]);
    const [dismissed, setDismissed] = useState<string[]>([]);
    const seenIds = useRef<Set<string> | null>(null);

    useEffect(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            if (Array.isArray(saved)) setDismissed(saved.filter((v) => typeof v === 'string'));
        } catch { /* ignore */ }
    }, []);

    const load = useCallback(async () => {
        if (!isWatcher || !user) return;
        const res = await getRecentRequestDecisionsAction();
        if (!res.success || !res.data) return;
        const others = res.data.filter((d) => d.userId !== user.id);

        // Na primeira carga só mostra os cartões; o aviso rápido é para o que chega depois.
        if (seenIds.current) {
            const fresh = others.filter((d) => !seenIds.current!.has(d.id));
            if (fresh.length === 1) {
                toast({
                    title: titleOf(fresh[0]),
                    description: fresh[0].details,
                    variant: fresh[0].kind === 'rejected' ? 'destructive' : 'default',
                    duration: 15000,
                });
            } else if (fresh.length > 1) {
                const accepted = fresh.filter((d) => d.kind === 'accepted').length;
                toast({
                    title: `${fresh.length} solicitações do site foram decididas`,
                    description: `${accepted} aceita(s) e ${fresh.length - accepted} recusada(s). Veja os detalhes no topo do painel.`,
                    duration: 15000,
                });
            }
        }
        seenIds.current = new Set(others.map((d) => d.id));
        setDecisions(others);
    }, [isWatcher, user, toast]);

    useEffect(() => { load(); }, [load]);

    useRealtimeUpdates((changed) => {
        if (changed.includes('requestDecisions')) load();
    });

    const dismiss = (ids: string[]) => {
        setDismissed((prev) => {
            // Guarda só o necessário: os avisos têm no máximo 24 h.
            const next = Array.from(new Set([...prev, ...ids])).slice(-200);
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
            return next;
        });
    };

    if (!isWatcher) return null;
    const visible = decisions.filter((d) => !dismissed.includes(d.id));
    if (visible.length === 0) return null;

    return (
        <div className="space-y-2 mb-4" aria-live="polite">
            {visible.length > 1 && (
                <div className="flex justify-end">
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => dismiss(visible.map((d) => d.id))}>
                        Dispensar todos
                    </Button>
                </div>
            )}
            {visible.map((d) => {
                const accepted = d.kind === 'accepted';
                return (
                    <Alert
                        key={d.id}
                        className={accepted
                            ? 'relative bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800'
                            : 'relative bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800'}
                    >
                        <div className="flex items-start gap-3">
                            {accepted
                                ? <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" aria-hidden="true" />
                                : <XCircle className="h-5 w-5 text-red-600 mt-0.5" aria-hidden="true" />}
                            <div className="flex-1">
                                <AlertTitle className="text-sm font-semibold flex flex-wrap items-center gap-2">
                                    {titleOf(d)}
                                    <span className="text-xs font-normal text-muted-foreground">
                                        • {format(new Date(d.timestamp), "dd/MM 'às' HH:mm", { locale: ptBR })}
                                    </span>
                                </AlertTitle>
                                <AlertDescription className="text-xs text-muted-foreground mt-1">
                                    {d.details}{' '}
                                    <Link href={accepted ? '/admin/pedidos' : '/admin/solicitacoes'} className="underline font-medium text-foreground">
                                        {accepted ? 'Ver pedidos' : 'Ver solicitações'}
                                    </Link>
                                </AlertDescription>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 -mr-2 -mt-2 opacity-60 hover:opacity-100"
                                onClick={() => dismiss([d.id])}
                                aria-label="Dispensar aviso"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </Alert>
                );
            })}
        </div>
    );
}
