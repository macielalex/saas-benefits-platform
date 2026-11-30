-- Data de cancelamento da adesão (NULL enquanto ativa).
ALTER TABLE "Subscription" ADD COLUMN "cancelledAt" TIMESTAMP(3);
