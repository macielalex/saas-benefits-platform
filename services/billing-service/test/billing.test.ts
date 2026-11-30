import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountForPeriod, currentPeriod } from '../src/billing.service';

const plan = 45000;

test('competência no formato AAAA-MM, com mês preenchido', () => {
  assert.equal(currentPeriod(new Date('2026-11-30T12:00:00Z')), '2026-11');
  assert.equal(currentPeriod(new Date('2026-03-05T00:00:00Z')), '2026-03');
});

test('mês de início é pró-rata pelos dias restantes, contando o dia de início', () => {
  // 16/11 a 30/11: 15 dos 30 dias de novembro.
  assert.equal(amountForPeriod({ amountCents: plan, startedAt: new Date('2026-11-16T10:00:00Z') }, '2026-11'), 22500);
});

test('início no dia 1 cobra o mês inteiro', () => {
  assert.equal(amountForPeriod({ amountCents: plan, startedAt: new Date('2026-11-01T00:00:00Z') }, '2026-11'), 45000);
});

test('pró-rata respeita o ano bissexto e arredonda para o centavo', () => {
  // 29/02/2028: 1 de 29 dias → 45000 / 29 = 1551,72 → 1552.
  assert.equal(amountForPeriod({ amountCents: plan, startedAt: new Date('2028-02-29T00:00:00Z') }, '2028-02'), 1552);
});

test('meses seguintes ao início cobram o valor integral', () => {
  assert.equal(amountForPeriod({ amountCents: plan, startedAt: new Date('2026-11-16T00:00:00Z') }, '2026-12'), 45000);
});

test('competências anteriores ao início não geram cobrança', () => {
  assert.equal(amountForPeriod({ amountCents: plan, startedAt: new Date('2026-11-16T00:00:00Z') }, '2026-10'), null);
});
