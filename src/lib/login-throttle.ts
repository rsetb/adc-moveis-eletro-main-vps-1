/*
 * Limite de tentativas de login (equipe e Área do Cliente) — USO NO SERVIDOR.
 * Após MAX_FAILURES erros dentro de WINDOW_MS, a conta fica bloqueada por
 * LOCK_MS. Fica em memória do processo (o sistema roda num servidor só); ao
 * reiniciar, as contagens zeram.
 */

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 10_000;

type Entry = { failures: number; firstAt: number; lockedUntil: number };

const g = globalThis as unknown as { __loginThrottle?: Map<string, Entry> };
const store: Map<string, Entry> = g.__loginThrottle ?? (g.__loginThrottle = new Map());

function normalize(key: string) {
    return String(key || '').trim().toLowerCase();
}

/** Minutos que faltam para liberar a conta, ou 0 se não está bloqueada. */
export function lockedMinutes(key: string, now = Date.now()): number {
    const entry = store.get(normalize(key));
    if (!entry || entry.lockedUntil <= now) return 0;
    return Math.ceil((entry.lockedUntil - now) / 60_000);
}

export function registerFailure(key: string, now = Date.now()): void {
    const k = normalize(key);
    let entry = store.get(k);
    if (!entry || now - entry.firstAt > WINDOW_MS) {
        entry = { failures: 0, firstAt: now, lockedUntil: 0 };
    }
    entry.failures += 1;
    if (entry.failures >= MAX_FAILURES) {
        entry.lockedUntil = now + LOCK_MS;
        entry.failures = 0;
        entry.firstAt = now;
    }
    store.set(k, entry);

    // Evita crescer sem limite: descarta as entradas mais antigas.
    if (store.size > MAX_ENTRIES) {
        for (const oldKey of store.keys()) {
            store.delete(oldKey);
            if (store.size <= MAX_ENTRIES) break;
        }
    }
}

export function clearFailures(key: string): void {
    store.delete(normalize(key));
}

export function lockedMessage(minutes: number) {
    return `Muitas tentativas erradas. Tente de novo em ${minutes} minuto${minutes === 1 ? '' : 's'}.`;
}
