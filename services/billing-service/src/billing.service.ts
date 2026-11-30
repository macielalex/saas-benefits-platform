import { prisma as defaultPrisma } from './db';
import type { PrismaClient } from '../generated/client/index.js';

type Db = PrismaClient;

/** Período de competência no formato AAAA-MM (comparável como texto). */
export function currentPeriod(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function daysInMonth(date: Date): number {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}

/**
 * Valor da fatura de uma competência para uma adesão:
 * - competência anterior ao início: sem cobrança (null);
 * - mês de início: pró-rata pelos dias restantes, contando o dia de início;
 * - meses seguintes: valor integral do plano.
 * O valor é arredondado para o centavo.
 */
export function amountForPeriod(sub: { amountCents: number; startedAt: Date }, period: string): number | null {
  const startPeriod = currentPeriod(sub.startedAt);
  if (period < startPeriod) return null;
  if (period > startPeriod) return sub.amountCents;

  const total = daysInMonth(sub.startedAt);
  const remaining = total - sub.startedAt.getUTCDate() + 1;
  return Math.round((sub.amountCents * remaining) / total);
}

export class BillingService {
  constructor(private readonly db: Db = defaultPrisma) {}

  async createSubscription(tenantId: string, beneficiaryId: string, planId: string) {
    const plan = await this.db.plan.findFirst({ where: { id: planId, tenantId } });
    if (!plan) throw new NotFoundError('plano não encontrado');
    return this.db.subscription.create({
      data: { tenantId, beneficiaryId, planId },
      include: { plan: true },
    });
  }

  /**
   * Cancela a adesão a partir da próxima competência. A fatura já emitida para a competência
   * atual permanece como está (sem estorno). Idempotente.
   */
  async cancelSubscription(tenantId: string, subscriptionId: string) {
    const sub = await this.db.subscription.findFirst({
      where: { id: subscriptionId, tenantId },
      include: { plan: true },
    });
    if (!sub) return null;
    if (sub.status === 'CANCELLED') return sub;
    return this.db.subscription.update({
      where: { id: sub.id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
      include: { plan: true },
    });
  }

  /** Gera a fatura da competência. Idempotente: chamar de novo não duplica. */
  async issueInvoice(subscriptionId: string, period: string) {
    const sub = await this.db.subscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true },
    });
    if (!sub) throw new NotFoundError('adesão não encontrada');
    if (sub.status !== 'ACTIVE') return null;

    const amountCents = amountForPeriod({ amountCents: sub.plan.amountCents, startedAt: sub.startedAt }, period);
    if (amountCents === null) return null;

    return this.db.invoice.upsert({
      where: { subscriptionId_period: { subscriptionId, period } },
      update: {},
      create: { tenantId: sub.tenantId, subscriptionId, period, amountCents },
    });
  }

  /** Fechamento mensal: uma fatura por adesão ativa, em todos os tenants. */
  async closeMonth(period: string): Promise<number> {
    const subs = await this.db.subscription.findMany({ where: { status: 'ACTIVE' }, select: { id: true } });
    for (const s of subs) await this.issueInvoice(s.id, period);
    return subs.length;
  }

  /**
   * Aplica um evento de pagamento. eventId já visto → no-op (idempotente).
   * Retorna false quando o evento era duplicado.
   */
  async applyPaymentEvent(event: { eventId: string; invoiceId: string; status: string }): Promise<boolean> {
    if (event.status !== 'PAID') return true;
    return this.db.$transaction(async (tx) => {
      // Checa antes de inserir: um erro de unique dentro da transação a abortaria no Postgres.
      const seen = await tx.webhookEvent.findUnique({ where: { eventId: event.eventId } });
      if (seen) return false;
      await tx.webhookEvent.create({ data: { eventId: event.eventId } });
      await tx.invoice.updateMany({
        where: { id: event.invoiceId, status: 'OPEN' },
        data: { status: 'PAID', paidAt: new Date() },
      });
      return true;
    });
  }
}

export class NotFoundError extends Error {}
