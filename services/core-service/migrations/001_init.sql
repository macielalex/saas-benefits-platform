CREATE TABLE IF NOT EXISTS imports (
  id          UUID PRIMARY KEY,
  tenant_id   TEXT NOT NULL,
  s3_key      TEXT NOT NULL,
  status      TEXT NOT NULL,
  attempts    INT  NOT NULL DEFAULT 0,
  rejected    INT  NOT NULL DEFAULT 0,
  last_error  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS beneficiaries (
  id         BIGSERIAL PRIMARY KEY,
  tenant_id  TEXT NOT NULL,
  matricula  TEXT NOT NULL,
  nome       TEXT NOT NULL,
  cargo      TEXT,
  import_id  UUID REFERENCES imports(id),
  UNIQUE (tenant_id, matricula)
);
