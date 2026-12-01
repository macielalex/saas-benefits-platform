# ADR-002 — Database per Service com Prisma ORM

- **Status:** aceita
- **Data:** 2026-11-29

## Contexto

Autenticação, cadastro e faturamento mudam em ritmos diferentes. Um esquema compartilhado criaria
acoplamento rígido entre eles.

## Opções consideradas

1. **Banco único com schemas compartilhados** — simples, mas acopla migrações e permissões.
2. **Banco lógico por serviço** (`db_auth`, `db_core`, `db_billing`) no mesmo PostgreSQL — isolamento
   de esquema com custo operacional baixo para o portfólio.

## Decisão

Cada serviço é dono exclusivo do seu banco lógico, com Prisma. Nenhuma consulta cruza bancos; a
integração acontece por contratos HTTP ou eventos.

## Consequências

- **Positivas:** migrações independentes; fronteiras claras; facilidade para extrair serviços depois.
- **Negativas:** dados replicados via eventos precisam de idempotência; consultas entre domínios
  viram chamadas de API.
- **Regra de verificação:** o architecture gate deve bloquear imports de Prisma client entre serviços.

Referências: [visao-geral.md](../arquitetura/visao-geral.md).
