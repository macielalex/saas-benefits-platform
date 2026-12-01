# Blueprint de Arquitetura — SaaS Multi-Tenant de Benefícios

Projeto de referência para demonstrar engenharia de sistemas distribuídos, mensageria resiliente,
observabilidade ponta a ponta e front-end white-label.

## 1. Topologia

Plataforma B2B2C: empresas clientes (**tenants**) acessam portais personalizados por subdomínio,
gerenciam colaboradores (**beneficiários**) e contratam planos com processamento assíncrono e
faturamento automatizado.

```mermaid
flowchart TB
  subgraph Client["Front-end White-Label (React 18 + Vite)"]
    UI["Portal Web<br/>(tenant-a.localhost / tenant-b.localhost)"]
  end
  subgraph Edge["Comunicação"]
    HTTP["REST / Axios<br/>(Interceptor JWT + X-Trace-Id)"]
    WS["Socket.io Client"]
  end
  subgraph Services["Microsserviços (Node.js 22 + TypeScript)"]
    AUTH["auth-service<br/>(NestJS + RS256/JWKS)"]
    CORE["core-service<br/>(Express + tsyringe)"]
    BILL["billing-service<br/>(NestJS + Worker + Cron)"]
    GW["gateway-ws<br/>(NestJS + Socket.io)"]
  end
  subgraph Infra["Infraestrutura & Mensageria (Docker / LocalStack)"]
    PG[("PostgreSQL 16<br/>(db_auth, db_core, db_billing)")]
    REDIS[("Redis 7<br/>(Cache + BullMQ + Pub/Sub)")]
    S3[("AWS S3<br/>(CSVs e PDFs)")]
    SQS[["AWS SQS<br/>(Filas + RedrivePolicy DLQ)"]]
  end
  UI --> HTTP
  UI <--> WS
  HTTP --> AUTH & CORE & BILL
  WS <--> GW
  AUTH --> PG & REDIS
  CORE --> PG & S3 & SQS
  BILL --> PG & SQS & REDIS
  GW <--> REDIS
```

### Decisões fundamentais

- **Database per Service:** cada serviço é dono do seu banco lógico (`db_auth`, `db_core`, `db_billing`).
  Nenhuma consulta cruza bancos; integração só por HTTP ou eventos. Ver [ADR-002](../adr/002-database-per-service.md).
- **Mesma imagem, três modos de processo:** `HTTP Server` (`main.ts`), `Queue Worker` (`worker.ts`) e
  `Cron Job` (`cron.ts`, fechamento mensal de faturas).
- **Propagação de contexto:** `AsyncLocalStorage` carrega `X-Trace-Id`, `tenantId` e autenticação
  através das camadas, sem poluir assinaturas de funções.

## 2. Serviços

| Serviço | Stack | Banco | Responsabilidade | Assíncrono |
|---|---|---|---|---|
| `auth-service` | NestJS + Prisma | `db_auth` | Autenticação, JWT `RS256`, `/.well-known/jwks.json`, RBAC (`ADMIN`, `RH`, `BENEFICIARIO`), refresh tokens | BullMQ + Redis (filas internas e rate limit) |
| `core-service` | Express (`tsyringe`) + Prisma + Zod | `db_core` | Tenants, beneficiários, catálogo de planos, regras de elegibilidade | Upload CSV no S3 e jobs no SQS |
| `billing-service` | NestJS + Prisma | `db_billing` | Adesões, cálculo de valores, fechamento de faturas (Cron), webhooks de pagamento (HMAC) | Worker SQS (`import.requested`, `subscription.created`) com DLQ |
| `gateway-ws` | NestJS + Socket.io | — | Tempo real com salas por `tenantId` e `userId` | Escuta Redis Pub/Sub |
| `portal-web` | React 18 + Vite + Chakra UI | — | Portal multi-tenant com tema por hostname | `socket.io-client` invalida cache do TanStack Query v5 |

## 3. Fluxos críticos

### Fluxo A: importação assíncrona, DLQ e tempo real

```mermaid
sequenceDiagram
  autonumber
  actor RH as Usuário RH (Portal)
  participant Core as core-service (HTTP)
  participant S3 as LocalStack S3
  participant SQS as LocalStack SQS (+ DLQ)
  participant Worker as core-service (Worker)
  participant Redis as Redis Pub/Sub
  participant WS as gateway-ws

  RH->>Core: POST /beneficiaries/import (planilha.csv)
  Core->>S3: Upload arquivo bruto (raw/tenant-a/import-123.csv)
  Core->>SQS: Envia evento { importId, s3Key, tenantId, traceId }
  Core-->>RH: 202 Accepted { importId, status: "PROCESSING" }
  loop Consumo em lote
    Worker->>SQS: Long polling (ReceiveMessage)
    Worker->>S3: Stream do CSV
    alt Registro válido
      Worker->>Worker: Persiste em db_core (idempotente)
    else Erro crítico / falha transiente
      Worker--xSQS: NACK (retry até maxReceiveCount: 3 → DLQ)
    end
  end
  Worker->>Redis: PUBLISH "tenant:empresa-a:events" (IMPORT_FINISHED)
  Redis->>WS: Entrega mensagem Pub/Sub
  WS-->>RH: Socket emit("import:updated")
  RH->>RH: React Query invalida cache e atualiza tabela
```

### Fluxo B: autenticação distribuída

1. O portal resolve o tenant por `window.location.hostname` e injeta tokens semânticos (`brand.*`, `surface.*`, `text.*`) no `ChakraProvider`.
2. Login retorna **Access Token** (curta duração) e **Refresh Token** (`HttpOnly Cookie`).
3. `core-service` e `billing-service` validam o JWT localmente via JWKS (cache curto no Redis).
4. O interceptor do Axios renova o token 30 segundos antes de expirar, ou faz `401 → refresh → retry`.

## 4. Estrutura do monorepo (planejada)

```text
saas-benefits-platform/
├── .github/workflows/ci.yml        # Lint, architecture gate, testes e build
├── docs/adr/                       # Architecture Decision Records
├── infra/
│   ├── postgres/init-databases.sql # Cria db_auth, db_core e db_billing
│   └── localstack/init-aws.sh      # Buckets S3, filas SQS e DLQs
├── services/
│   ├── auth-service/               # NestJS + Prisma
│   ├── core-service/               # Express + tsyringe + Prisma (HTTP + Worker)
│   ├── billing-service/            # NestJS + Prisma (HTTP + Worker + Cron)
│   └── gateway-ws/                 # NestJS + Socket.io
├── apps/portal-web/                # React 18 + Vite + Chakra UI (feature-based)
├── tools/architecture-gate.mjs     # Valida fronteiras entre features e tokens
├── docker-compose.yml
├── Makefile                        # make up, make seed, make test
└── package.json
```

## 5. Infra local

`docker-compose.yml` previsto com: PostgreSQL 16 (com `init-databases.sql`), Redis 7,
LocalStack 3.8 (`SERVICES: sqs,s3`, região `us-east-1`) e Jaeger 1.60 (UI na `16686`, OTLP HTTP na `4318`).

## 6. Cenário de caos e resiliência (demo do README)

1. Upload de `samples/beneficiaries-with-errors.csv` (10 válidos, 2 com payload corrompido).
2. Rastrear no Jaeger pelo `X-Trace-Id` a árvore `portal-web → core (HTTP) → SQS → core (Worker)`.
3. Após 3 tentativas (`maxReceiveCount: 3`), ver as mensagens em `beneficiaries-import-dlq` sem travar os demais clientes.
4. Corrigir o registro e rodar `make dlq-reprocess`; a tela atualiza via WebSocket.

## 7. Governança e CI

Workflow `ci.yml` em `main` e PRs: `npm ci`, `node tools/architecture-gate.mjs`, typecheck, lint,
testes unitários e de contrato.

## 8. Roadmap (sprints)

- [ ] **Sprint 1 — Fundação & infra:** monorepo, `docker-compose.yml`, scripts de init (SQL e AWS), `auth-service` com JWT RS256/JWKS.
- [ ] **Sprint 2 — Core (Express):** `core-service` com `tsyringe` + Prisma, middleware JWKS com cache Redis e `AsyncLocalStorage`.
- [ ] **Sprint 3 — Mensageria & DLQ:** upload CSV no S3, publicação no SQS, `worker.ts` e `dlq:reprocess`.
- [ ] **Sprint 4 — Billing & Cron:** `billing-service` consumindo adesões e gerando faturas agendadas.
- [ ] **Sprint 5 — Portal white-label & tempo real:** tema por subdomínio e Socket.io via `gateway-ws`.
- [ ] **Sprint 6 — Observabilidade, ADRs & CI:** OpenTelemetry + Jaeger, 3 ADRs, README com Mermaid, `ci.yml` ativo.
