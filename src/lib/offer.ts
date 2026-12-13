import type { Product } from '@/lib/types';

/**
 * A oferta ("de R$ X por R$ Y", selo de desconto, vitrine de ofertas) só vale
 * enquanto a promoção está em vigor. Antes, quando o contador chegava a zero, o
 * produto continuava aparecendo como oferta — o que pode ser visto como
 * propaganda enganosa (CDC, art. 37). Sem data de término, vale enquanto
 * estiver marcada como oferta.
 */
export function isOfferActive(
  p: Pick<Product, 'onSale' | 'originalPrice' | 'price' | 'promotionEndDate'>,
  now: Date = new Date(),
): boolean {
  if (!p.onSale) return false;
  if (typeof p.originalPrice !== 'number' || !(p.originalPrice > p.price)) return false;
  if (p.promotionEndDate) {
    const end = new Date(p.promotionEndDate);
    if (!Number.isNaN(end.getTime()) && end <= now) return false;
  }
  return true;
}

/** Desconto da oferta em fração (0,25 = 25%). Zero se não há oferta ativa. */
export function offerDiscount(p: Pick<Product, 'onSale' | 'originalPrice' | 'price' | 'promotionEndDate'>, now: Date = new Date()): number {
  return isOfferActive(p, now) ? 1 - p.price / p.originalPrice! : 0;
}
