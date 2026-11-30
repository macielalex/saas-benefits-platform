import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/password';

test('hash verifica a senha correta e rejeita a errada', async () => {
  const stored = await hashPassword('123456');
  assert.equal(await verifyPassword('123456', stored), true);
  assert.equal(await verifyPassword('654321', stored), false);
});

test('hashes do mesmo texto são diferentes (salt aleatório)', async () => {
  assert.notEqual(await hashPassword('abc'), await hashPassword('abc'));
});

test('formato inválido nunca verifica', async () => {
  assert.equal(await verifyPassword('abc', 'texto-qualquer'), false);
});
