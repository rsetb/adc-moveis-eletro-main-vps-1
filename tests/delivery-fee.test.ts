import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDeliveryZone, sanitizeDeliveryZones, deliveryFeeCents } from '../src/lib/delivery-fee';
import { resplitInstallments, installmentsUntouched } from '../src/lib/order-freight';

const zone = (name: string, fee: number) => ({ name, fee, keywords: [], cepPrefixes: [] });

test('Taxa: bairro do cliente bate com o nome cadastrado (sem acento e sem maiúscula)', () => {
    const zones = [zone('Sapiranga-Coité', 20), zone('Edson Queiroz', 30)];
    assert.equal(findDeliveryZone(zones, 'Sapiranga')?.name, 'Sapiranga-Coité');
    assert.equal(findDeliveryZone(zones, 'COITE')?.name, 'Sapiranga-Coité');
    assert.equal(findDeliveryZone(zones, 'Sapiranga / Coité')?.name, 'Sapiranga-Coité');
    assert.equal(findDeliveryZone(zones, 'Edson Queiroz')?.fee, 30);
    assert.equal(findDeliveryZone(zones, 'Messejana'), null);
    assert.equal(findDeliveryZone(zones, ''), null);
});

test('Taxa: renomear o bairro muda quem paga (sem palavra-chave antiga)', () => {
    const renamed = [{ name: 'Messejana', fee: 30, keywords: ['edson queiroz'], cepPrefixes: ['6083'] }];
    assert.equal(findDeliveryZone(renamed, 'Edson Queiroz'), null);
    assert.equal(findDeliveryZone(renamed, 'Messejana')?.fee, 30);
});

test('Taxa: nome vazio ou só com números não cobra de todo mundo', () => {
    assert.equal(findDeliveryZone([zone('', 20)], 'Centro'), null);
    assert.equal(findDeliveryZone([zone('01/11/2026', 20)], 'Centro 01'), null);
    assert.equal(sanitizeDeliveryZones([zone('  ', 20), zone('Centro', 10)]).length, 1);
});

test('Taxa: palavra inteira (Centro não bate com Centrolândia) e taxa zero ignorada', () => {
    assert.equal(findDeliveryZone([zone('Centro', 10)], 'Centrolândia'), null);
    assert.equal(findDeliveryZone([zone('Centro', 0)], 'Centro'), null);
});

test('Taxa: limpeza ao salvar arredonda centavos e refaz as palavras-chave', () => {
    const [z] = sanitizeDeliveryZones([{ name: ' Sapiranga-Coité ', fee: 20.555, keywords: ['velha'], cepPrefixes: ['6083'], notice: ' A partir de 01/11 ' }]);
    assert.equal(z.name, 'Sapiranga-Coité');
    assert.equal(z.fee, 20.56);
    assert.deepEqual(z.keywords, ['sapiranga', 'coite']);
    assert.deepEqual(z.cepPrefixes, []);
    assert.equal(z.notice, 'A partir de 01/11');
    assert.equal(deliveryFeeCents(z), 2056);
});

test('Taxa: parcelas refeitas sem a taxa (R$ 4.210 com R$ 30 de frete em 11x)', () => {
    const insts = Array.from({ length: 11 }, (_, i) => ({ installmentNumber: i + 1, dueDate: `d${i}`, amount: 382.73, status: 'Pendente', paidAmount: 0, payments: [] }));
    assert.equal(installmentsUntouched(insts), true);
    const fixed = resplitInstallments(insts, 418000);
    assert.equal(fixed.reduce((s, i) => s + Math.round(i.amount * 100), 0), 418000);
    assert.equal(fixed[0].amount, 380);
    assert.equal(fixed[10].dueDate, 'd10');
    assert.equal(installmentsUntouched([{ status: 'Pendente', paidAmount: 10 }]), false);
});
