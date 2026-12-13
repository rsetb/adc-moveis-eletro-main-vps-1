import type { DeliveryZone } from './types';

/*
 * Regra ÚNICA da taxa de entrega, usada pelo servidor (que grava a taxa no
 * pedido), pelo checkout (que mostra o aviso) e pela configuração.
 *
 * O bairro do cliente é comparado com o NOME do bairro cadastrado. Antes a
 * comparação usava palavras-chave criadas só na primeira vez que o bairro era
 * salvo (e prefixos de CEP sem campo na tela): renomear um bairro não mudava
 * quem pagava, e um nome vazio fazia todo endereço "pagar".
 */

/** minúsculas, sem acentos e com tudo que não é letra/número virando espaço. */
export function normalizeZoneText(value: string): string {
    return String(value || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

/**
 * Partes do nome que identificam o bairro. "Sapiranga-Coité" ou
 * "Sapiranga / Coité" valem para os dois bairros; partes sem letra ou com
 * menos de 3 caracteres são ignoradas.
 */
export function zoneNameParts(name: string): string[] {
    return Array.from(new Set(
        String(name || '')
            .split(/[-/,;|]+/)
            .map(normalizeZoneText)
            .filter(part => part.length >= 3 && /[a-z]/.test(part)),
    ));
}

/** Primeiro bairro com taxa cujo nome aparece (palavra inteira) no bairro do cliente. */
export function findDeliveryZone(zones: DeliveryZone[] | undefined | null, neighborhood: string): DeliveryZone | null {
    const bairro = ` ${normalizeZoneText(neighborhood)} `;
    if (bairro.trim() === '') return null;
    for (const zone of zones ?? []) {
        if (!(Number(zone?.fee) > 0)) continue;
        if (zoneNameParts(zone.name).some(part => bairro.includes(` ${part} `))) return zone;
    }
    return null;
}

/** Taxa em centavos (inteiro), para somar ao total sem erro de arredondamento. */
export function deliveryFeeCents(zone: DeliveryZone | null): number {
    return zone ? Math.max(0, Math.round(Number(zone.fee) * 100)) : 0;
}

/**
 * Limpa a lista antes de gravar: nome obrigatório, taxa ≥ 0 em centavos, aviso
 * curto, e palavras-chave refeitas a partir do nome (os prefixos de CEP, que a
 * tela não mostrava, saem).
 */
export function sanitizeDeliveryZones(input: unknown): DeliveryZone[] {
    if (!Array.isArray(input)) return [];
    return input
        .filter((z: any) => z && typeof z === 'object' && String(z.name ?? '').trim() !== '')
        .slice(0, 50)
        .map((z: any) => {
            const name = String(z.name).trim().slice(0, 100);
            const fee = Math.max(0, Math.round((Number(z.fee) || 0) * 100) / 100);
            const notice = typeof z.notice === 'string' ? z.notice.trim().slice(0, 80) : '';
            return {
                name,
                fee,
                keywords: zoneNameParts(name),
                cepPrefixes: [],
                showInNotice: z.showInNotice ?? true,
                ...(notice ? { notice } : {}),
            } as DeliveryZone;
        });
}
