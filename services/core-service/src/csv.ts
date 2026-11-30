export type BeneficiaryRow = { matricula: string; nome: string; cargo: string };

/** Erro de infraestrutura/dados que deve ser reentregue (retry) e, após o limite, ir para a DLQ. */
export class CorruptedRecordError extends Error {}

const HEADER = 'matricula,nome,cargo';

/**
 * Regras:
 * - Cabeçalho inválido ou registro com marcador CORROMPIDO: erro (a mensagem volta à fila).
 * - Linha com matrícula fora do padrão ou sem nome: rejeitada (contada, não reprocessada).
 */
export function parseCsv(text: string): { valid: BeneficiaryRow[]; rejected: number } {
  const [header, ...lines] = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (header !== HEADER) throw new CorruptedRecordError(`cabeçalho inválido: "${header ?? ''}"`);

  const valid: BeneficiaryRow[] = [];
  let rejected = 0;

  for (const line of lines) {
    if (line.includes('CORROMPIDO')) {
      throw new CorruptedRecordError(`registro corrompido: ${line}`);
    }
    const [matricula = '', nome = '', cargo = ''] = line.split(',').map((s) => s.trim());
    if (!/^\d{4,}$/.test(matricula) || !nome) {
      rejected++;
      continue;
    }
    valid.push({ matricula, nome, cargo });
  }

  return { valid, rejected };
}
