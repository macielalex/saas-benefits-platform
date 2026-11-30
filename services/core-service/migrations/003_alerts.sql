-- Alertas de operação. tenant_id NULL = alerta global (ex.: fila de mortas).
CREATE TABLE IF NOT EXISTS alerts (
  id          BIGSERIAL PRIMARY KEY,
  tenant_id   TEXT,
  rule        TEXT NOT NULL,
  severity    TEXT NOT NULL,
  message     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS alerts_active_idx ON alerts (tenant_id, rule) WHERE resolved_at IS NULL;
