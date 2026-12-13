import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commissionFromProducts } from '../src/lib/commission';

const products = [
    { id: 'p-perc', commissionType: 'percentage', commissionValue: 10 },
    { id: 'p-fixo', commissionType: 'fixed', commissionValue: 25 },
    { id: 'p-sem', commissionType: null, commissionValue: null },
];

test('Comissão: sem vendedor é zero', () => {
    assert.equal(commissionFromProducts([{ id: 'p-perc', price: 100, quantity: 1 }], products, ''), 0);
});

test('Comissão: percentual, fixo por unidade e 5% para produto sem regra', () => {
    const items = [
        { id: 'p-perc', price: 200, quantity: 2 }, // 10% de 400 = 40
        { id: 'p-fixo', price: 999, quantity: 3 }, // 25 x 3 = 75
        { id: 'p-sem', price: 100, quantity: 1 },  // 5% de 100 = 5
    ];
    assert.equal(commissionFromProducts(items, products, 'vend-1'), 120);
});

test('Comissão: arredonda em centavos', () => {
    // 5% de 33,33 = 1,6665 -> 1,67
    assert.equal(commissionFromProducts([{ id: 'x', price: 33.33, quantity: 1 }], [], 'vend-1'), 1.67);
});
