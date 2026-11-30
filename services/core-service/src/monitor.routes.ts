import { Router } from 'express';
import { requireAuth, type AuthUser } from './auth';
import { activeAlertsFor, failedImportsFor, summaryFor } from './metrics';

/** Endpoints de monitoramento. Mesma regra de RBAC e de tenant das demais rotas. */
export function monitorRouter(): Router {
  const router = Router();
  router.get('/monitor/summary', requireAuth(['ADMIN', 'RH']), async (_req, res) => {
    const { tid } = res.locals.user as AuthUser;
    res.json(await summaryFor(tid));
  });
  router.get('/monitor/alerts', requireAuth(['ADMIN', 'RH']), async (_req, res) => {
    const { tid } = res.locals.user as AuthUser;
    res.json(await activeAlertsFor(tid));
  });
  router.get('/monitor/failures', requireAuth(['ADMIN', 'RH']), async (_req, res) => {
    const { tid } = res.locals.user as AuthUser;
    res.json(await failedImportsFor(tid));
  });
  return router;
}
