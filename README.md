# SaaS de benefícios multi-tenant

![CI](https://github.com/macielalex/saas-benefits-platform/actions/workflows/ci.yml/badge.svg)

Plataforma B2B2C em que o RH de cada empresa inclui colaboradores em benefícios por CSV. O projeto mostra como isso funciona com microsserviços: importação assíncrona com validação, retry e fila de mortas (DLQ), cobrança com pró-rata, atualização em tempo real e monitoramento. Os dados são fictícios.

![Fluxo: envio, processamento, falha e monitoramento](docs/capturas/fluxo.gif)

![Login](docs/capturas/login.png)
![Faturas](docs/capturas/faturas.png)

## Arquitetura

```mermaid
flowchart LR
  P[Portal<br/>React + Chakra] -->|HTTP| C[Core API]
  P -->|login e refresh| A[Auth<br/>JWT RS256 + JWKS]
  P -->|HTTP| B[Billing API]
  P <-->|WebSocket| G[Gateway<br/>Socket.io]
  C -->|SQS| W[Worker do core]
  B -->|SQS| BW[Worker do billing]
  W -->|Pub/Sub| R[(Redis)]
  R --> G
  C & W & B & BW --- DB[(Postgres<br/>um banco por serviço)]
  C & W --- S3[(S3 + SQS<br/>LocalStack)]
```

Cada serviço tem o próprio banco. A integração passa só por API ou fila. Os traces atravessam HTTP, fila e banco e vão para o Jaeger.

## Demonstração online

**https://macielalex.github.io/saas-benefits-platform/**

Versão estática do portal, com dados fictícios e sem backend: login com "Preencher com o acesso de demonstração", envio de CSV, monitoramento e arquitetura funcionam no navegador. Os envios não são gravados e a demonstração não tem Jaeger nem as APIs reais.

## Rodar

Precisa de Docker.

```bash
docker compose --profile app up -d --build
```

Depois, abra http://empresa-a.localhost:5173 e entre com `rh@empresa-a.com` / `123456` (ou clique em "Preencher com o acesso de demonstração"). A Empresa B fica em `empresa-b.localhost:5173`.

## Roteiro de 5 minutos

1. **Importações:** envie `samples/01-valido.csv`. Ele vira "Concluída" em poucos segundos, sem recarregar a página.
2. **Falhas:** envie `samples/03-com-erro.csv`. Ele tenta três vezes e falha, e a lista mostra o motivo.
3. **Monitoramento:** a página mostra os números das últimas 24 horas, os alertas ativos e a seção de falhas com o detalhe técnico.
4. **Arquitetura:** a página mostra o estado de cada serviço ao vivo e o caminho de uma importação.
5. **Traces:** o link da última importação abre o Jaeger em http://localhost:16686, com os spans de HTTP, S3, SQS, Postgres e Redis.

## Decisões principais

Cada decisão tem contexto, alternativas e consequências. Veja [docs/adr](docs/adr/README.md).

| Decisão | Por quê |
|---|---|
| [SQS com DLQ no lugar de Kafka](docs/adr/001-sqs-dlq-over-kafka.md) | Retry e fila de mortas prontos, sem operar um cluster. |
| [Banco por serviço](docs/adr/002-database-per-service.md) | Migrações independentes e fronteiras claras. |
| [Tenant pelo hostname e tokens de tema](docs/adr/003-white-label-host-resolution.md) | Um único build serve todas as empresas. |
| [Segredos obrigatórios e bloqueio de login](docs/adr/004-seguranca-autenticacao.md) | Produção não sobe sem segredos; força bruta é limitada. |

Mais detalhes da arquitetura em [docs/arquitetura/visao-geral.md](docs/arquitetura/visao-geral.md).

## Stack

TypeScript em todos os serviços. Core com Express e Prisma, auth e billing com NestJS, gateway com Socket.io, portal com React, Vite e Chakra UI. Postgres, Redis, S3 e SQS (LocalStack em desenvolvimento), OpenTelemetry com Jaeger.

## Testes

- Unitários: `npm test` (19 testes de regras de negócio, CSV, senha e alertas).
- Integração: `npm run test:integration` sobe os serviços reais e cobre autenticação, isolamento entre empresas, DLQ, billing e tempo real. Precisa da infra rodando (`docker compose up -d`).
- Ponta a ponta do portal: `npm run test:e2e` roda seis cenários no navegador, contra a stack no ar.

O CI do GitHub roda gate de arquitetura, typecheck, testes unitários e integração.

## O que eu faria em produção

- **Dados pessoais:** CPF com criptografia ou tokenização, e política de retenção conforme a LGPD. Este projeto usa só dados fictícios.
- **Segredos:** cofre de segredos, rotação da chave RSA com período de convivência no JWKS.
- **Login:** limite de tentativas distribuído e MFA para perfis administrativos.
- **Operação:** alertas enviados por canal (e-mail ou Slack), não só exibidos no portal; backup e restauração testados.
- **Build:** a imagem ainda tem cerca de 1,1 GB e roda o código compilado com dependências de produção. Dá para reduzir.

## Documentação

- [Guia de desenvolvimento](docs/desenvolvimento.md): como rodar cada serviço, scripts e variáveis.
- [Decisões de arquitetura](docs/adr/README.md).
- [Visão geral](docs/arquitetura/visao-geral.md).
