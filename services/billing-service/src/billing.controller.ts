import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config';
import { BillingService, currentPeriod, NotFoundError } from './billing.service';
import { AuthUser, JwtRolesGuard, Roles } from './auth';
import { prisma } from './db';
import { publish } from './queue';

@Controller()
export class BillingController {
  constructor(@Inject(BillingService) private readonly billing: BillingService) {}

  @Post('subscriptions')
  @UseGuards(JwtRolesGuard)
  @Roles('ADMIN', 'RH')
  async subscribe(
    @Req() req: Request & { user?: AuthUser },
    @Body() body: { beneficiaryId?: string; planId?: string },
  ) {
    if (!body?.beneficiaryId || !body.planId) throw new BadRequestException('informe beneficiaryId e planId');
    try {
      const sub = await this.billing.createSubscription(req.user!.tid, body.beneficiaryId, body.planId);
      // Emissão da primeira fatura acontece no worker, de forma assíncrona.
      await publish({ type: 'subscription.created', subscriptionId: sub.id, tenantId: sub.tenantId, period: currentPeriod() });
      return sub;
    } catch (err) {
      if (err instanceof NotFoundError) throw new NotFoundException(err.message);
      throw err;
    }
  }

  @Get('invoices')
  @UseGuards(JwtRolesGuard)
  @Roles('ADMIN', 'RH')
  invoices(@Req() req: Request & { user?: AuthUser }) {
    return prisma.invoice.findMany({
      where: { tenantId: req.user!.tid },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  // Webhook do provedor: autenticado por HMAC do corpo bruto, não por JWT.
  @Post('webhooks/payments')
  async paymentWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Body() body: { eventId?: string; invoiceId?: string; status?: string },
  ) {
    const signature = String(req.headers['x-signature'] ?? '');
    const expected = createHmac('sha256', config.webhookSecret).update(req.rawBody ?? '').digest('hex');
    const ok = signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    if (!ok) throw new UnauthorizedException('assinatura inválida');

    if (!body?.eventId || !body.invoiceId || !body.status) throw new BadRequestException('payload incompleto');
    const applied = await this.billing.applyPaymentEvent({
      eventId: body.eventId,
      invoiceId: body.invoiceId,
      status: body.status,
    });
    return { ok: true, duplicate: !applied };
  }
}
