import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentPeriod, invoiceAmount } from '../src/billing.service';

test('competência no formato AAAA-MM, com mês preenchido', () => {
  assert.equal(currentPeriod(new Date('2026-11-30T12:00:00Z')), '2026-11');
  assert.equal(currentPeriod(new Date('2026-03-05T00:00:00Z')), '2026-03');
});

test('fatura usa o valor integral do plano', () => {
  assert.equal(invoiceAmount({ amountCents: 45000 }), 45000);
});
