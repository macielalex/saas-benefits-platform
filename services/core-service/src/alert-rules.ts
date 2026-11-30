// Regras de alerta. Funções puras: recebem fatos já medidos e devolvem o que está fora do normal.

export type Severity = 'alta' | 'media' | 'baixa';
export type Finding = { tenantId: string | null; rule: string; severity: Severity; message: string };

export type TenantFacts = {
  tenantId: string;
  failedLast15min: number;
  stuckPastTwoMinutes: number;
  lastImport: { imported: number; rejected: number } | null;
};

export const RULES = {
  FAILED_IMPORTS: { rule: 'FAILED_IMPORTS', severity: 'alta' as Severity },
  IMPORT_STUCK: { rule: 'IMPORT_STUCK', severity: 'media' as Severity },
  HIGH_REJECTION: { rule: 'HIGH_REJECTION', severity: 'baixa' as Severity },
  DLQ_BACKLOG: { rule: 'DLQ_BACKLOG', severity: 'media' as Severity },
};

/** Limiares: poucos o bastante para a demonstração disparar, altos o bastante para não ser ruído. */
export const THRESHOLDS = { failedPer15min: 2, rejectionRatio: 0.3 };

export function evaluateTenant(f: TenantFacts): Finding[] {
  const out: Finding[] = [];
  if (f.failedLast15min >= THRESHOLDS.failedPer15min) {
    out.push({
      tenantId: f.tenantId,
      ...RULES.FAILED_IMPORTS,
      message: `${f.failedLast15min} importações falharam nos últimos 15 minutos. Veja as falhas recentes abaixo.`,
    });
  }
  if (f.stuckPastTwoMinutes > 0) {
    out.push({
      tenantId: f.tenantId,
      ...RULES.IMPORT_STUCK,
      message: `${f.stuckPastTwoMinutes} importação(ões) em processamento há mais de 2 minutos.`,
    });
  }
  if (f.lastImport) {
    const total = f.lastImport.imported + f.lastImport.rejected;
    if (total > 0 && f.lastImport.rejected / total > THRESHOLDS.rejectionRatio) {
      out.push({
        tenantId: f.tenantId,
        ...RULES.HIGH_REJECTION,
        message: `A última importação rejeitou ${Math.round((100 * f.lastImport.rejected) / total)}% das linhas.`,
      });
    }
  }
  return out;
}

export function evaluateDlq(depth: number): Finding[] {
  if (depth <= 0) return [];
  return [{ tenantId: null, ...RULES.DLQ_BACKLOG, message: `${depth} mensagem(ns) na fila de mortas (DLQ), sem processamento. Veja as falhas recentes abaixo.` }];
}
