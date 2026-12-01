# ADR-004 — Segurança de autenticação: segredos obrigatórios, bloqueio de login e cookie seguro

- **Status:** aceita
- **Data:** 2026-11-30

## Contexto

O recorte inicial tinha segredos com valor padrão no código (senha de banco, segredo do webhook e chave RSA gerada em disco), cookie de refresh sem `Secure` fora de produção e nenhum limite de tentativas no login. Isso é aceitável em desenvolvimento e inaceitável em produção.

## Opções consideradas

1. **Arquivo `.env` por ambiente** — prático, mas o risco de um segredo de produção acabar commitado ou copiado continua.
2. **Segredos obrigatórios em produção, com valor padrão só fora dela** — o serviço recusa subir sem a variável. Os valores de desenvolvimento nunca chegam a produção.
3. **Bloqueio de conta permanente após falhas** — evita força bruta, mas permite negar acesso a qualquer pessoa sabendo um e-mail.

## Decisão

- Em produção, `DATABASE_URL`, `AUTH_DATABASE_URL`, `BILLING_DATABASE_URL`, `PAYMENT_WEBHOOK_SECRET` e `AUTH_PRIVATE_KEY_PEM` são obrigatórias. A chave RSA não é gerada em disco nesse ambiente; ela vem de um cofre de segredos.
- Cookie de refresh sempre `HttpOnly`, `Secure` e `SameSite=Strict`.
- Login bloqueado por 15 minutos após 5 falhas para o par tenant+e-mail, inclusive para e-mail inexistente, para não revelar quem está cadastrado. Limite de 50 tentativas por minuto por IP. Contadores no Redis, compartilhados entre instâncias.
- Cabeçalhos de segurança com `helmet` em todos os serviços HTTP.

## Consequências

- **Positivas:** um erro de configuração em produção aparece na subida, e não em uso. O bloqueio temporário limita força bruta sem permitir bloqueio permanente de terceiros.
- **Negativas:** um atacante pode forçar o bloqueio temporário de um usuário legítimo, por até 15 minutos. Aceito porque o custo é baixo e temporário.
- **Pendências:** rotação automática da chave RSA com período de convivência (publicar a nova chave no JWKS antes de assinar com ela) e MFA para perfis administrativos ficaram para uma próxima etapa.

Referências: [ADR-001](001-sqs-dlq-over-kafka.md) (mensageria), plataforma em `saas-benefits-platform/README.md` (seção Segurança).
