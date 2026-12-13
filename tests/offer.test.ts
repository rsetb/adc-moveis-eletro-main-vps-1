import test from 'node:test';
import assert from 'node:assert/strict';
import { isOfferActive, offerDiscount } from '../src/lib/offer';

const now = new Date('2026-12-13T12:00:00Z');
const base = { onSale: true, originalPrice: 200, price: 150 };

test('Oferta: vale enquanto a promoção não terminou', () => {
  assert.equal(isOfferActive({ ...base, promotionEndDate: '2026-12-20T00:00:00Z' }, now), true);
  assert.equal(offerDiscount({ ...base, promotionEndDate: '2026-12-20T00:00:00Z' }, now), 0.25);
});

test('Oferta: depois do fim da promoção deixa de aparecer como oferta', () => {
  assert.equal(isOfferActive({ ...base, promotionEndDate: '2026-12-10T00:00:00Z' }, now), false);
  assert.equal(offerDiscount({ ...base, promotionEndDate: '2026-12-10T00:00:00Z' }, now), 0);
});

test('Oferta: sem data de término vale enquanto estiver marcada', () => {
  assert.equal(isOfferActive({ ...base }, now), true);
});

test('Oferta: não vale sem marcação ou com preço "de" menor ou igual ao atual', () => {
  assert.equal(isOfferActive({ ...base, onSale: false }, now), false);
  assert.equal(isOfferActive({ ...base, originalPrice: 150 }, now), false);
  assert.equal(isOfferActive({ ...base, originalPrice: undefined }, now), false);
});
