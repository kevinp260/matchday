COMPOSE_DEV := docker compose -f compose.yml
COMPOSE_PROD := docker compose -f compose.prod.yml --env-file .env.prod

.DEFAULT_GOAL := help

.PHONY: help up down restart logs ps \
        backend-migrate backend-makemigrations backend-shell backend-dbshell \
        backend-superuser backend-check backend-test backend-logs \
        worker-logs beat-logs \
        frontend-install frontend-dev frontend-build frontend-lint frontend-typecheck \
        prod-up prod-down prod-restart prod-logs prod-ps \
        prod-backend-migrate prod-backend-shell prod-backend-dbshell \
        prod-backend-superuser prod-backend-check prod-backend-logs \
        prod-worker-logs prod-beat-logs

help:
	@echo "Matchday -- most-used commands"
	@echo ""
	@echo "Dev stack (compose.yml: db + backend)"
	@echo "  make up                      Start the stack"
	@echo "  make down                    Stop the stack"
	@echo "  make restart                 Restart the stack"
	@echo "  make logs                    Tail logs for all services"
	@echo "  make ps                      Show container status"
	@echo ""
	@echo "Dev backend (Django, runs inside the backend container)"
	@echo "  make backend-migrate         Apply migrations -- NOT run automatically, do this after pulling/writing one"
	@echo "  make backend-makemigrations  Generate migrations from model changes"
	@echo "  make backend-shell           Django shell"
	@echo "  make backend-dbshell         psql shell into the db container"
	@echo "  make backend-superuser       Create a Django admin superuser"
	@echo "  make backend-check           Django system checks"
	@echo "  make backend-test            Run backend tests"
	@echo "  make backend-logs            Tail backend logs only"
	@echo "  make worker-logs             Tail celery worker logs only"
	@echo "  make beat-logs               Tail celery beat (reminder scheduler) logs only"
	@echo ""
	@echo "Frontend (Vite/React, runs on the host)"
	@echo "  make frontend-install        npm install"
	@echo "  make frontend-dev            Start the Vite dev server"
	@echo "  make frontend-build          Production build (tsc -b && vite build)"
	@echo "  make frontend-lint           eslint"
	@echo "  make frontend-typecheck      tsc --noEmit"
	@echo ""
	@echo "Prod stack (compose.prod.yml + .env.prod: db + backend + frontend)"
	@echo "  make prod-up                 Start the stack"
	@echo "  make prod-down               Stop the stack"
	@echo "  make prod-restart            Restart the stack"
	@echo "  make prod-logs               Tail logs for all services"
	@echo "  make prod-ps                 Show container status"
	@echo ""
	@echo "Prod backend"
	@echo "  make prod-backend-migrate    Apply migrations -- NOT run automatically"
	@echo "  make prod-backend-shell      Django shell"
	@echo "  make prod-backend-dbshell    psql shell into the db container"
	@echo "  make prod-backend-superuser  Create a Django admin superuser"
	@echo "  make prod-backend-check      Django system checks"
	@echo "  make prod-backend-logs       Tail backend logs only"
	@echo "  make prod-worker-logs        Tail celery worker logs only"
	@echo "  make prod-beat-logs          Tail celery beat (reminder scheduler) logs only"

# --- Dev stack -----------------------------------------------------------

up:
	$(COMPOSE_DEV) up -d

down:
	$(COMPOSE_DEV) down

restart: down up

logs:
	$(COMPOSE_DEV) logs -f

ps:
	$(COMPOSE_DEV) ps

# --- Dev backend -----------------------------------------------------------
# The backend container's command is a plain runserver/gunicorn -- there's
# no entrypoint step that runs `migrate` on boot, so this has to be run by
# hand after pulling new migrations or writing your own.

backend-migrate: up
	$(COMPOSE_DEV) exec backend python manage.py migrate

backend-makemigrations: up
	$(COMPOSE_DEV) exec backend python manage.py makemigrations

backend-shell: up
	$(COMPOSE_DEV) exec backend python manage.py shell

backend-dbshell: up
	$(COMPOSE_DEV) exec db psql -U matchday -d matchday

backend-superuser: up
	$(COMPOSE_DEV) exec backend python manage.py createsuperuser

backend-check: up
	$(COMPOSE_DEV) exec backend python manage.py check

backend-test: up
	$(COMPOSE_DEV) exec backend python manage.py test

backend-logs:
	$(COMPOSE_DEV) logs -f backend

worker-logs:
	$(COMPOSE_DEV) logs -f worker

beat-logs:
	$(COMPOSE_DEV) logs -f beat

# --- Frontend (host, not containerized) -----------------------------------

frontend-install:
	cd frontend && npm install

frontend-dev:
	cd frontend && npm run dev

frontend-build:
	cd frontend && npm run build

frontend-lint:
	cd frontend && npm run lint

frontend-typecheck:
	cd frontend && npx tsc --noEmit -p tsconfig.app.json

# --- Prod stack ------------------------------------------------------------
# Requires .env.prod to exist (copy .env.prod.example and fill in real
# values) -- compose.prod.yml's db/backend services load it via env_file.

prod-up:
	$(COMPOSE_PROD) up -d

prod-down:
	$(COMPOSE_PROD) down

prod-restart: prod-down prod-up

prod-logs:
	$(COMPOSE_PROD) logs -f

prod-ps:
	$(COMPOSE_PROD) ps

# --- Prod backend ----------------------------------------------------------
# No makemigrations/test targets here on purpose -- migrations should be
# written and committed from dev, then only ever applied (not generated)
# against production.

prod-backend-migrate: prod-up
	$(COMPOSE_PROD) exec backend python manage.py migrate

prod-backend-shell: prod-up
	$(COMPOSE_PROD) exec backend python manage.py shell

prod-backend-dbshell: prod-up
	$(COMPOSE_PROD) exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

prod-backend-superuser: prod-up
	$(COMPOSE_PROD) exec backend python manage.py createsuperuser

prod-backend-check: prod-up
	$(COMPOSE_PROD) exec backend python manage.py check

prod-backend-logs:
	$(COMPOSE_PROD) logs -f backend

prod-worker-logs:
	$(COMPOSE_PROD) logs -f worker

prod-beat-logs:
	$(COMPOSE_PROD) logs -f beat
