# Architecture Decision Records

Cada decisão relevante vira um arquivo `NNN-titulo-curto.md`, copiando [ADR-000-modelo.md](ADR-000-modelo.md).

## Regras

- Números são sequenciais e nunca são reutilizados.
- ADR aceita não é editada; para mudar de ideia, crie outro ADR que substitua o anterior.
- Atualize o índice abaixo ao criar um ADR.

## Índice

| ADR | Título | Status |
|---|---|---|
| [001](001-sqs-dlq-over-kafka.md) | AWS SQS + DLQ em vez de Apache Kafka | aceita |
| [002](002-database-per-service.md) | Database per Service com Prisma ORM | aceita |
| [003](003-white-label-host-resolution.md) | White-label multi-tenant por hostname e architecture gate | aceita |
| [004](004-seguranca-autenticacao.md) | Segurança de autenticação: segredos obrigatórios, bloqueio de login e cookie seguro | aceita |
