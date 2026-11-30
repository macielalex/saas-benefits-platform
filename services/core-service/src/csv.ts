export type BeneficiaryRow = { matricula: string; nome: string; cargo: string };

/** Erro de dados que deve ser reentregue (retry) e, após o limite, ir para a DLQ. */
export class CorruptedRecordError extends Error {}

const HEADER = 'matricula,nome,cargo';

/**
 * Regras:
 * - Cabeçalho inválido ou registro com marcador CORROMPIDO: erro (a mensagem volta à fila).
 * - Linha com matrícula fora do padrão ou sem nome: rejeitada (contada, não reprocessada).
 *
 * As mensagens de erro citam só a posição do registro, nunca o conteúdo: o conteúdo tem dados
 * pessoais e não deve chegar a logs nem a spans de trace.
 */
export function parseCsv(text: string): { valid: BeneficiaryRow[]; rejected: number } {
  const [header, ...lines] = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (header !== HEADER) throw new CorruptedRecordError('cabeçalho inválido');

  const valid: BeneficiaryRow[] = [];
  let rejected = 0;

  lines.forEach((line, index) => {
    if (line.includes('CORROMPIDO')) {
      throw new CorruptedRecordError(`registro corrompido na posição ${index + 1}`);
    }
    const [matricula = '', nome = '', cargo = ''] = line.split(',').map((s) => s.trim());
    if (!/^\d{4,}$/.test(matricula) || !nome) {
      rejected++;
      return;
    }
    valid.push({ matricula, nome, cargo });
  });

  return { valid, rejected };
}
