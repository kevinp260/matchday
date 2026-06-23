COMPOSE := docker compose

.DEFAULT_GOAL := help

.PHONY: help up down restart logs ps \
        backend-migrate backend-makemigrations backend-shell backend-dbshell \
        backend-superuser backend-check backend-test backend-logs \
        frontend-install frontend-dev frontend-build frontend-lint frontend-typecheck

help:
	@echo "Matchday -- most-used commands"
	@echo ""
	@echo "Stack (docker compose: db + backend)"
	@echo "  make up                      Start the stack"
	@echo "  make down                    Stop the stack"
	@echo "  make restart                 Restart the stack"
	@echo "  make logs                    Tail logs for all services"
	@echo "  make ps                      Show container status"
	@echo ""
	@echo "Backend (Django, runs inside the backend container)"
	@echo "  make backend-migrate         Apply migrations -- NOT run automatically, do this after pulling/writing one"
	@echo "  make backend-makemigrations  Generate migrations from model changes"
	@echo "  make backend-shell           Django shell"
	@echo "  make backend-dbshell         psql shell into the db container"
	@echo "  make backend-superuser       Create a Django admin superuser"
	@echo "  make backend-check           Django system checks"
	@echo "  make backend-test            Run backend tests"
	@echo "  make backend-logs            Tail backend logs only"
	@echo ""
	@echo "Frontend (Vite/React, runs on the host)"
	@echo "  make frontend-install        npm install"
	@echo "  make frontend-dev            Start the Vite dev server"
	@echo "  make frontend-build          Production build (tsc -b && vite build)"
	@echo "  make frontend-lint           eslint"
	@echo "  make frontend-typecheck      tsc --noEmit"

# --- Stack -------------------------------------------------------------

up:
	$(COMPOSE) up -d

down:
	$(COMPOSE) down

restart: down up

logs:
	$(COMPOSE) logs -f

ps:
	$(COMPOSE) ps

# --- Backend -------------------------------------------------------------
# The backend container's command is a plain runserver/gunicorn -- there's
# no entrypoint step that runs `migrate` on boot, so this has to be run by
# hand after pulling new migrations or writing your own.

backend-migrate: up
	$(COMPOSE) exec backend python manage.py migrate

backend-makemigrations: up
	$(COMPOSE) exec backend python manage.py makemigrations

backend-shell: up
	$(COMPOSE) exec backend python manage.py shell

backend-dbshell: up
	$(COMPOSE) exec db psql -U matchday -d matchday

backend-superuser: up
	$(COMPOSE) exec backend python manage.py createsuperuser

backend-check: up
	$(COMPOSE) exec backend python manage.py check

backend-test: up
	$(COMPOSE) exec backend python manage.py test

backend-logs:
	$(COMPOSE) logs -f backend

# --- Frontend ------------------------------------------------------------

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
