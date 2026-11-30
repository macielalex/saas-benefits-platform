-- Quantidade de beneficiários válidos gravados por esta importação (não muda quando outra reimporta).
ALTER TABLE imports ADD COLUMN IF NOT EXISTS imported INT NOT NULL DEFAULT 0;
