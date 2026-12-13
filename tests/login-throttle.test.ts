import test from 'node:test';
import assert from 'node:assert/strict';
import { clearFailures, lockedMinutes, registerFailure } from '../src/lib/login-throttle';

const MIN = 60_000;

test('Login: bloqueia após 5 erros e libera depois de 15 minutos', () => {
  const key = 'test:bloqueio';
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) registerFailure(key, t0 + i);
  assert.equal(lockedMinutes(key, t0 + 10), 0, '4 erros ainda não bloqueiam');

  registerFailure(key, t0 + 10);
  assert.equal(lockedMinutes(key, t0 + 10), 15, 'o 5º erro bloqueia por 15 min');
  assert.equal(lockedMinutes(key, t0 + 10 + 14 * MIN), 1);
  assert.equal(lockedMinutes(key, t0 + 10 + 15 * MIN), 0, 'libera depois de 15 min');
});

test('Login: erros antigos (fora da janela de 15 min) não somam', () => {
  const key = 'test:janela';
  const t0 = 5_000_000;
  for (let i = 0; i < 4; i++) registerFailure(key, t0);
  registerFailure(key, t0 + 16 * MIN);
  assert.equal(lockedMinutes(key, t0 + 16 * MIN), 0);
});

test('Login: acerto zera a contagem e a chave ignora maiúsculas/espaços', () => {
  const key = 'test:Zera';
  const t0 = 9_000_000;
  for (let i = 0; i < 4; i++) registerFailure(key, t0);
  clearFailures('  TEST:zera ');
  registerFailure(key, t0 + 1);
  assert.equal(lockedMinutes(key, t0 + 1), 0);
});
