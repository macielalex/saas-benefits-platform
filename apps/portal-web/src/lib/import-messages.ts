// Traduz erros técnicos do processamento para uma explicação que o RH consiga agir.
export function friendlyError(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.includes('cabeçalho')) {
    return 'A primeira linha do arquivo deve ser exatamente: matricula,nome,cargo';
  }
  const position = raw.match(/posição (\d+)/);
  if (raw.includes('corrompido')) {
    return position
      ? `Há um problema no registro ${position[1]} do arquivo. Corrija essa linha e envie o arquivo de novo.`
      : 'Há um problema em um dos registros do arquivo. Corrija e envie de novo.';
  }
  return 'O arquivo não pôde ser processado. Tente enviar novamente em instantes.';
}

export const CSV_TEMPLATE = 'matricula,nome,cargo\n1001,Nome do colaborador,Cargo\n';

/** Número de linhas de dados (sem o cabeçalho e sem linhas vazias). */
export function countDataRows(csv: string): number {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  return Math.max(lines.length - 1, 0);
}
