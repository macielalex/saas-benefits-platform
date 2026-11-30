import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDlq, evaluateTenant } from '../src/alert-rules';

const base = { tenantId: 'empresa-a', failedLast15min: 0, stuckPastTwoMinutes: 0, lastImport: null };

test('sem problemas não abre alerta', () => {
  assert.deepEqual(evaluateTenant(base), []);
});

test('duas falhas em 15 minutos abrem alerta de importações falhando', () => {
  const [a] = evaluateTenant({ ...base, failedLast15min: 2 });
  assert.equal(a.rule, 'FAILED_IMPORTS');
  assert.equal(a.severity, 'alta');
  assert.equal(a.tenantId, 'empresa-a');
});

test('uma falha isolada não abre alerta', () => {
  assert.deepEqual(evaluateTenant({ ...base, failedLast15min: 1 }), []);
});

test('importação presa há mais de 2 minutos abre alerta', () => {
  assert.equal(evaluateTenant({ ...base, stuckPastTwoMinutes: 1 })[0].rule, 'IMPORT_STUCK');
});

test('rejeição acima de 30% na última importação abre alerta baixo', () => {
  const [a] = evaluateTenant({ ...base, lastImport: { imported: 6, rejected: 4 } });
  assert.equal(a.rule, 'HIGH_REJECTION');
  assert.match(a.message, /40%/);
});

test('rejeição de 30% ou menos não abre alerta', () => {
  assert.deepEqual(evaluateTenant({ ...base, lastImport: { imported: 7, rejected: 3 } }), []);
});

test('DLQ com mensagens abre alerta global; fila vazia não', () => {
  const [a] = evaluateDlq(3);
  assert.equal(a.rule, 'DLQ_BACKLOG');
  assert.equal(a.tenantId, null);
  assert.deepEqual(evaluateDlq(0), []);
});
