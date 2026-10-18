ENV ?= dev

ifeq ($(ENV),dev)
COMPOSE_FILE := compose.yml
ENV_FILE := .env
else ifeq ($(ENV),prod)
COMPOSE_FILE := compose.prod.yml
ENV_FILE := .env.prod
else
$(error Unknown ENV "$(ENV)" -- expected "dev" or "prod")
endif

COMPOSE := docker compose -f $(COMPOSE_FILE) --env-file $(ENV_FILE)

.DEFAULT_GOAL := help

.PHONY: help build up down restart logs ps \
        migrate makemigrations shell dbshell superuser check test

help:
	@echo "Matchday -- most-used commands"
	@echo ""
	@echo "Every target takes ENV=dev (default) or ENV=prod, e.g. make up ENV=prod"
	@echo ""
	@echo "Stack (db + backend + notify-worker + reminders, +frontend in prod)"
	@echo "  make build                   Build images"
	@echo "  make up                      Build and start the stack"
	@echo "  make down                    Stop and remove the stack"
	@echo "  make restart                 down + up"
	@echo "  make logs [SERVICE=name]     Tail logs (all services, or just one)"
	@echo "  make ps                      Show container status"
	@echo ""
	@echo "Backend (Django, runs inside the backend container)"
	@echo "  make migrate                 Apply migrations -- NOT run automatically, do this after pulling/writing one"
	@echo "  make makemigrations          Generate migrations from model changes"
	@echo "  make shell                   Django shell"
	@echo "  make dbshell                 psql shell into the db container"
	@echo "  make superuser               Create a Django admin superuser"
	@echo "  make check                   Django system checks"
	@echo "  make test                    Run backend tests"

# --- Stack -------------------------------------------------------------

build:
	$(COMPOSE) build

# --remove-orphans: also stops containers a compose change removed (e.g. the
# old Celery/Redis ones), instead of leaving them running.
up:
	$(COMPOSE) up -d --build --remove-orphans

down:
	$(COMPOSE) down

restart: down up

logs:
	$(COMPOSE) logs -f $(SERVICE)

ps:
	$(COMPOSE) ps

# --- Backend (Django, runs inside the backend container) -------------------
# Migrations aren't applied automatically on boot, so `make migrate` has to
# be run by hand after pulling or writing one. Write/generate migrations in
# dev; only ever apply (not generate) them against prod.

migrate: up
	$(COMPOSE) exec backend python manage.py migrate

makemigrations: up
	$(COMPOSE) exec backend python manage.py makemigrations

shell: up
	$(COMPOSE) exec backend python manage.py shell

dbshell: up
	$(COMPOSE) exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

superuser: up
	$(COMPOSE) exec backend python manage.py createsuperuser

check: up
	$(COMPOSE) exec backend python manage.py check

test: up
	$(COMPOSE) exec backend python manage.py test
