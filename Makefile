.PHONY: up down wait install migrate dev simulate simulate-ok status dlq-reprocess typecheck

up:
	docker compose up -d --wait
	@$(MAKE) wait
	@echo ""
	@echo "Infra no ar:"
	@echo "  Jaeger UI   http://localhost:16686"
	@echo "  LocalStack  http://localhost:4566"

wait:
	@for i in $$(seq 1 60); do curl -sf http://localhost:4566/_localstack/health >/dev/null 2>&1 && break; sleep 2; done
	@curl -sf http://localhost:4566/_localstack/health >/dev/null && echo "LocalStack pronto"

down:
	docker compose down -v

install:
	npm install

migrate: install
	npm run migrate

# Sobe o HTTP e o worker juntos (Ctrl+C encerra os dois).
dev: migrate
	npm run dev

simulate:
	npm run simulate

simulate-ok:
	npm run simulate -- --ok

status:
	npm run status

dlq-reprocess:
	npm run dlq:reprocess

typecheck:
	npm run typecheck
