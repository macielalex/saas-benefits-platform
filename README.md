# SaaS Benefits Platform — recorte executável

Recorte simulável do SaaS multi-tenant de benefícios descrito no blueprint
(`saas-beneficios-blueprint`). Hoje roda a **importação de beneficiários**
ponta a ponta, com fila SQS, DLQ, S3, Postgres e traces no Jaeger.

Ainda não estão implementados: `auth-service`, `billing-service`, `gateway-ws` e `portal-web`.

## O que dá para ver e simular

| Recurso | Endereço |
|---|---|
| Traces distribuídos (Jaeger) | http://localhost:16686 |
| LocalStack (S3 e SQS) | http://localhost:4566 |
| API do core-service | http://localhost:4010 (ajustável com `PORT`) |

## Pré-requisitos

Docker com `docker compose`, Node.js 22+ e npm.

## Subir

```bash
docker compose up -d --wait          # Postgres, Redis, LocalStack, Jaeger
npm install
npm run migrate                      # aplica migrações em db_core
PORT=4010 npm run dev                # HTTP (api) + worker juntos
```

`make` também funciona com os mesmos passos (ver `Makefile`).

## Simular

```bash
API_URL=http://localhost:4010 npm run simulate          # 10 válidos + 2 CORROMPIDO → DLQ
API_URL=http://localhost:4010 npm run simulate -- --ok  # fluxo feliz
npm run status                                          # profundidade das filas e últimas importações
npm run dlq:reprocess                                   # devolve mensagens da DLQ para a fila principal
```

Roteiro de demonstração:

1. `npm run simulate`: o worker tenta três vezes e falha em cada uma (`registro corrompido`).
2. `npm run status`: a mensagem aparece na DLQ e a importação fica em `PROCESSING` com `attempts = 3`.
3. Abra o trace indicado pelo `simulate` no Jaeger: a árvore vai do `import.request` (HTTP) até os `import.process` (worker).
4. `npm run dlq:reprocess`: devolve a mensagem para a fila. Ela falha de novo, porque o registro corrompido continua no arquivo.
5. Para resolver de verdade, envie um CSV corrigido como nova importação com `--ok`.

## Estrutura

```
docker-compose.yml                  infra local
infra/                              init do Postgres e do LocalStack (bucket e filas + DLQ)
services/core-service/src/
  http.ts                           API: POST /beneficiaries/import, GET /imports/:id
  worker.ts                         consumidor SQS, retry e propagação de trace
  csv.ts                            regras de validação do CSV
  tracing.ts                        OpenTelemetry → Jaeger (OTLP HTTP)
services/core-service/migrations/   schema de imports e beneficiaries
scripts/                            migrate, simulate, status, dlq-reprocess
```

## Decisões relacionadas

Veja os ADRs no blueprint: [SQS + DLQ em vez de Kafka](../saas-beneficios-blueprint/docs/adr/001-sqs-dlq-over-kafka.md) e [database per service](../saas-beneficios-blueprint/docs/adr/002-database-per-service.md).

## Correções registradas

- **Contagem por importação:** `imports.imported` guarda quantos beneficiários válidos a importação gravou. Reimportar o mesmo arquivo não muda a contagem de importações anteriores.
- **Falha definitiva:** na 3ª tentativa com erro a importação vira `FAILED`. Ao reprocessar a DLQ, volta para `PROCESSING`.
- **Dados pessoais fora de logs e traces:** erros citam só a posição do registro. Nenhum conteúdo de linha entra em spans.
- **Traces persistentes:** o Jaeger grava em disco (volume `jaegertraces`) e sobrevive a reinícios do contêiner. Ele roda como root só para escrever nesse volume, o que é aceitável só em ambiente local.
- **Origens e URLs configuráveis:** `PORTAL_ORIGIN_PATTERN` define as origens aceitas por CORS (padrão `<tenant>.localhost:5173`); `VITE_*` define as URLs do portal.
- **Testes automatizados:** `npm test` roda 8 testes unitários (regras de CSV, hash de senha e cálculo de competência). O CI executa o gate, o typecheck e os testes.

## Auth-service

Autenticação com JWT RS256, refresh token rotativo em cookie HttpOnly e RBAC (`ADMIN`, `RH`, `BENEFICIARIO`).

```bash
npm run auth:migrate                 # aplica migrações em db_auth
npm run auth:seed                    # usuários de demonstração (senha 123456, só local)
AUTH_PORT=4020 npm run dev:auth      # gera as chaves em services/auth-service/.keys na primeira execução
```

| Endpoint | Descrição |
|---|---|
| `POST /auth/login` | `{ tenantId, email, password }` → `accessToken` e cookie `refresh_token` |
| `POST /auth/refresh` | Rotaciona o refresh token; reuso de token revogado encerra as sessões do usuário |
| `POST /auth/logout` | Revoga o refresh token e limpa o cookie |
| `GET /auth/me` | Claims do access token (Bearer) |
| `GET /auth/users` | Lista usuários do tenant; restrito a `ADMIN` e `RH` |
| `GET /.well-known/jwks.json` | Chave pública para validação distribuída (core-service e billing-service) |

Decisões: [ADR-002](../saas-beneficios-blueprint/docs/adr/002-database-per-service.md) (banco próprio do serviço).

## Core-service autenticado

O core-service valida o access token via JWKS do auth-service (`AUTH_JWKS_URL`, padrão `http://localhost:4020/.well-known/jwks.json`):

- `POST /beneficiaries/import` e `GET /imports/:id` exigem Bearer token de perfil `ADMIN` ou `RH`.
- O tenant vem da claim `tid` do token. `GET /imports/:id` filtra por esse tenant, então uma empresa não lê importações de outra.
- `npm run simulate` faz login como `rh@<tenant>.com` antes de enviar o CSV.

## Billing-service

Adesões a planos, geração de faturas, fechamento mensal e webhook de pagamento. Usa o `db_billing` e valida o access token via JWKS do auth-service.

```bash
npm run billing:migrate && npm run billing:generate && npm run billing:seed
BILLING_PORT=4030 npm run dev:billing    # HTTP
npm run billing:worker                   # consumidor de billing-events (DLQ: billing-events-dlq)
npm run billing:cron -- --once           # fecha a competência atual (idempotente)
```

| Endpoint | Descrição |
|---|---|
| `POST /subscriptions` | `{ beneficiaryId, planId }` → cria a adesão e publica `subscription.created`; a fatura é gerada pelo worker (RH/ADMIN) |
| `GET /invoices` | Faturas do tenant do token (RH/ADMIN) |
| `POST /webhooks/payments` | Pagamento do provedor; valida `X-Signature` (HMAC-SHA256 do corpo) e ignora `eventId` repetido |

Regras de cobrança:

- Uma fatura por adesão e competência (`UNIQUE`); reprocessar não duplica.
- **Pró-rata no mês de início:** a cobrança é proporcional aos dias restantes do mês, contando o dia de início (ex.: adesão em 16/11 de um plano de R$ 450,00 cobra R$ 225,00). Arredonda para o centavo.
- **Meses seguintes:** valor integral do plano.
- **Antes do início:** nenhuma cobrança.
- **Cancelamento** (`POST /subscriptions/:id/cancel`, RH/ADMIN): encerra a cobrança a partir da próxima competência. A fatura já emitida para a competência atual permanece, sem estorno. Repetir o cancelamento é idempotente; adesão de outra empresa retorna 404.
- O webhook de pagamento responde 200 em todos os casos válidos, inclusive para eventos duplicados.

## Gateway-ws (tempo real)

Entrega eventos de progresso das importações aos clientes conectados, via Socket.io.

```bash
npm run dev:gateway     # porta 4040 (GATEWAY_PORT)
npm run watch           # monitor de terminal: conecta como RH de empresa-a e imprime os eventos
TENANT=empresa-b npm run watch
```

Fluxo: o worker do core publica `IMPORT_UPDATED` no canal Redis `tenant:<tid>:events`; o gateway assina `tenant:*:events` e emite `import:updated` apenas para a sala `tenant:<tid>`.

- Conexão exige `auth.token` (access token RS256, validado via JWKS). Sem token válido, o servidor emite `error` e desconecta.
- Cada conexão entra nas salas `tenant:<tid>` e `user:<sub>`.
- Eventos: `status` `PROCESSING` a cada tentativa com erro, e `DONE` no sucesso.

## Portal-web (front-end white-label)

React 18 + Vite + Chakra UI. O hostname define o tenant e o tema: `empresa-a.localhost:5173` usa o acento da empresa A, `empresa-b.localhost:5173` o da empresa B.

```bash
npm run portal
```

Abra http://empresa-a.localhost:5173 (ou empresa-b) e entre com `rh@<tenant>.com` / `123456`.

- O access token fica só em memória. O refresh token é um cookie HttpOnly do auth-service, usado para restaurar a sessão ao abrir a página.
- A renovação acontece 30 segundos antes da expiração. Um 401 em qualquer chamada dispara refresh e repetição da requisição.
- A tela de importações recebe os eventos do gateway-ws e atualiza a tabela sem recarregar.
- Cores só em `apps/portal-web/src/design/tokens.ts`. O architecture gate bloqueia hexadecimal em outros arquivos e imports entre features.
- Abas: Importações (envio de CSV e histórico) e Faturas.

## Testes

```bash
npm test                  # unitários (regras de CSV, hash de senha, competência): não precisam de infra
npm run test:integration  # fluxos ponta a ponta com os serviços reais; requer docker compose up -d
```

O teste de integração sobe auth, core (HTTP e worker), billing (HTTP e worker) e gateway em portas 41x0, roda migrações e seeds, e esvazia as filas de importação e de billing antes de começar. Por isso:

- Pare os serviços de desenvolvimento antes de rodar (workers ativos disputariam as mesmas filas).
- Os cenários cobrem: login e rotação de refresh token com detecção de reuso, RBAC, isolamento entre tenants, importação válida, falha com DLQ e reprocessamento, tempo real por tenant, billing com webhook assinado, idempotência do cron.

No CI, o job `integration` sobe a infra com `docker compose`, roda a suíte e derruba a infra no fim.

## Segurança

Em produção (`NODE_ENV=production`) os serviços **não sobem** sem estas variáveis; os valores de desenvolvimento só existem fora de produção:

| Variável | Serviço | Observação |
|---|---|---|
| `DATABASE_URL`, `AUTH_DATABASE_URL`, `BILLING_DATABASE_URL` | core, auth, billing | Credenciais dos bancos |
| `AUTH_PRIVATE_KEY_PEM` | auth | Chave RSA de assinatura, vinda de um cofre; nunca gerada em disco em produção |
| `PAYMENT_WEBHOOK_SECRET` | billing | Segredo HMAC do provedor de pagamento |
| `PORTAL_ORIGIN_PATTERN` | auth, core, billing | Origens do portal aceitas por CORS |

Outras proteções:

- Cookie de refresh sempre `HttpOnly`, `Secure` e `SameSite=Strict`.
- Login bloqueado por 15 minutos após 5 falhas para o par tenant+e-mail (inclusive e-mail inexistente, para não revelar cadastros). Limite de 50 logins por minuto por IP. Os contadores ficam no Redis.
- `helmet` nos três serviços HTTP.
- Seeds (`auth:seed`, `billing:seed`) recusam rodar com `NODE_ENV=production`.

## Observabilidade

Todos os serviços exportam traces via OTLP para o Jaeger (`OTEL_EXPORTER_OTLP_ENDPOINT`, padrão `http://localhost:4318`). A instrumentação é automática: HTTP, Express e Nest, Postgres via Prisma, AWS SDK (S3 e SQS), Redis e as chamadas HTTP entre serviços. O contexto do trace atravessa o HTTP e a fila SQS, então uma importação aparece inteira: `import.request` (core, HTTP) → `S3.PutObject` / `SQS` → `import.process` (worker).

Para ver: http://localhost:16686, serviço `core-service`, `billing-service`, `auth-service` ou `gateway-ws`.

A instrumentação precisa do hook ESM antes dos módulos. Os scripts já o incluem (`node --import tsx --import @opentelemetry/instrumentation/hook.mjs ...`). Ao executar um serviço à mão, use o mesmo formato. Ruído de DNS, TCP e leitura de arquivos é desativado em cada `tracing.ts`.

## Build de produção

`scripts/build.mjs` compila os sete processos com esbuild. Dependências npm ficam externas; o código do repositório é empacotado. O cliente Prisma do billing é copiado para `generated/` e importado de fora do bundle, porque o engine do Prisma precisa dos arquivos ao lado do cliente.

## Rodar tudo em contêineres

```bash
docker compose up -d                          # só a infra (Postgres, Redis, LocalStack, Jaeger)
docker compose --profile app up -d --build    # infra + migrações/seeds + serviços + portal
```

Com o perfil `app`, o portal fica em http://localhost:5173 (use `empresa-a.localhost:5173` ou `empresa-b.localhost:5173`), o Jaeger em http://localhost:16686, e as APIs nas portas 4010 (core), 4020 (auth), 4030 (billing) e 4040 (gateway).

- Uma imagem de backend serve todos os serviços. Cada contêiner escolhe o processo pelo comando (HTTP, worker ou cron).
- `migrate` roda as migrações e os seeds uma vez, antes dos serviços.
- Os contêineres rodam com `NODE_ENV=development`, por isso usam os valores de desenvolvimento dos segredos. Para um ambiente real, `NODE_ENV=production` com os segredos de [Segurança](#segurança).
- A imagem de runtime executa o JavaScript compilado (`dist/`), sem `tsx`, com só as dependências de produção. A imagem `tools` (com `tsx` e Prisma CLI) fica restrita às migrações e seeds.

Compilar à mão:

```bash
npm run build   # gera dist/*.mjs e o cliente Prisma do billing em generated/
node --import @opentelemetry/instrumentation/hook.mjs dist/core-http.mjs
```

## Capturas

Dados fictícios. Tela de login com o tema da Empresa A e a tela de faturas.

![Login do portal](docs/capturas/login.png)

![Faturas](docs/capturas/faturas.png)

## Dados e segurança no repositório

- Todos os dados são fictícios. As senhas `123456` (usuários de demonstração) e `adminpassword` (Postgres local) existem só em desenvolvimento e são recusadas pela configuração em `NODE_ENV=production`.
- Não há chaves privadas, `.env` nem credenciais no histórico do git. Chaves geradas em desenvolvimento ficam em `services/auth-service/.keys/`, ignorado pelo git.
- Os commits trazem o e-mail do autor nos metadados, como em qualquer repositório git público.

## Testes do portal (ponta a ponta)

Com a stack no ar (`docker compose --profile app up -d`), rode no navegador:

```bash
npm run test:e2e   # 6 cenários: login, envio de CSV, monitoramento, arquitetura, faturas e sessão expirada
```

Usa o Chrome instalado (`CHROME_PATH`, padrão `/usr/bin/google-chrome`).
