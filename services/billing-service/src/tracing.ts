import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { PrismaInstrumentation } from '@prisma/instrumentation';

// Importar este módulo antes de qualquer código de aplicação.
// A instrumentação automática (HTTP, Express/Nest, pg, AWS SDK, ioredis) precisa do hook ESM
// carregado antes dos módulos: os scripts usam `--import @opentelemetry/instrumentation/hook.mjs`.
process.env.OTEL_SERVICE_NAME ??= 'billing-service';

const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318';

const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
  instrumentations: [
    // Prisma não usa o driver pg: o instrumento próprio gera os spans das consultas.
    new PrismaInstrumentation(),
    getNodeAutoInstrumentations({
      // Ruído sem valor para esta arquitetura: leitura de arquivos, DNS e abertura de socket TCP.
      '@opentelemetry/instrumentation-fs': { enabled: false },
      '@opentelemetry/instrumentation-dns': { enabled: false },
      '@opentelemetry/instrumentation-net': { enabled: false },
    }),
  ],
});

sdk.start();

const shutdown = () => sdk.shutdown().finally(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
