# ADR-003 — White-label multi-tenant por hostname e architecture gate

- **Status:** aceita
- **Data:** 2026-11-29

## Contexto

Precisamos servir várias identidades visuais a partir de um único build estático, sem vazar código
ou estilos entre domínios de tenants.

## Opções consideradas

1. **Build separado por tenant** — isolamento total, mas custo de build e deploy cresce com cada cliente.
2. **Build único com resolução por hostname** — o tema é carregado em runtime a partir do subdomínio.

## Decisão

- Tenants são registrados por subdomínio (`empresa-a.localhost`, `empresa-b.localhost`).
- O design system usa tokens semânticos (`brand.*`, `surface.*`, `text.*`), nunca cores hexadecimais diretas.
- Um `architecture-gate.mjs` no CI bloqueia imports entre `features/` e cores hardcoded.

## Consequências

- **Positivas:** um artefato estático para todos os tenants; regras de fronteira verificadas automaticamente.
- **Negativas:** o tema depende de resolução correta do hostname; testes precisam cobrir cada tenant.

Referências: Fluxo B em [visao-geral.md](../arquitetura/visao-geral.md).
