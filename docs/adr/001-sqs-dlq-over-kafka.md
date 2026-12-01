# ADR-001 — AWS SQS + DLQ em vez de Apache Kafka

- **Status:** aceita
- **Data:** 2026-11-29

## Contexto

Precisamos de processamento assíncrono desacoplado (importação de CSV, faturamento) com baixa
sobrecarga operacional e isolamento de falhas por mensagem.

## Opções consideradas

1. **Apache Kafka** — log distribuído, alta vazão e replay, mas exige operação de cluster e
   tratamento de falhas por mensagem mais manual.
2. **AWS SQS com RedrivePolicy** — fila gerenciada com DLQ nativa após `maxReceiveCount`.

## Decisão

Usar **SQS com RedrivePolicy** para filas de trabalho. Redis Pub/Sub fica restrito a eventos
efêmeros de WebSocket.

## Consequências

- **Positivas:** DLQ pronta, reprocessamento simples (`dlq:reprocess`), sem cluster para operar.
- **Negativas:** sem replay de histórico como no Kafka; ordenação exige FIFO quando necessário.
- **Monitorar:** profundidade da DLQ e idade da mensagem mais antiga.

Referências: Sprint 3 e Fluxo A em [visao-geral.md](../arquitetura/visao-geral.md).
