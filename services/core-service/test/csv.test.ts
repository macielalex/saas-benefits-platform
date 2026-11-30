import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CorruptedRecordError, parseCsv } from '../src/csv';

test('aceita linhas válidas e conta as rejeitadas', () => {
  const r = parseCsv('matricula,nome,cargo\n1001,Ana,Analista\nabc,Sem matrícula,X\n1002,,Y\n');
  assert.equal(r.valid.length, 1);
  assert.equal(r.rejected, 2);
  assert.deepEqual(r.valid[0], { matricula: '1001', nome: 'Ana', cargo: 'Analista' });
});

test('registro CORROMPIDO gera erro de retry sem expor o conteúdo da linha', () => {
  assert.throws(
    () => parseCsv('matricula,nome,cargo\n2001,Maria Secreta,CORROMPIDO\n'),
    (err) => err instanceof CorruptedRecordError && err.message === 'registro corrompido na posição 1',
  );
});

test('cabeçalho inválido gera erro de retry', () => {
  assert.throws(() => parseCsv('nome,matricula\n1,A\n'), CorruptedRecordError);
});
