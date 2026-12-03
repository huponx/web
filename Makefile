# pnpm comes from corepack when it is not installed (the version is pinned by packageManager).
PNPM ?= $(shell command -v pnpm 2>/dev/null || echo corepack pnpm)
APPS := dict bill money evn admin portal auth-ui

.PHONY: help format format-check install dev-dict dev-bill dev-money dev-evn dev-admin dev-auth dev-portal lint typecheck test build ci e2e docker

help:
	@printf '%s\n' \
		'install     pnpm install --frozen-lockfile' \
		'dev-<app>   Vite dev server (dict :3000, bill :3001, money :3005, evn :3006, admin :3002, auth :3003 with /auth-api proxied to identity, portal :3004)' \
		'lint        eslint' \
		'format      prettier --write (code only: ts, tsx, css, json, js); format-check only checks' \
		'typecheck   tsc in every package and in e2e' \
		'test        vitest in every package' \
		'build       production build of every app' \
		'ci          lint, format check, typecheck, test, build' \
		'e2e         Playwright against a real identity + gatekeeper (needs Postgres, Redis, Go)' \
		'docker      docker build of every app image (build/<app>/Dockerfile)'

export PATH := $(CURDIR)/node_modules/.bin:$(PATH)

install:
	$(PNPM) install --frozen-lockfile

dev-dict dev-bill dev-money dev-evn dev-admin dev-auth dev-portal:
	$(PNPM) $(subst -,:,$@)

lint typecheck test build ci:
	$(PNPM) $@

format:
	$(PNPM) format

format-check:
	$(PNPM) format:check

e2e:
	$(PNPM) e2e

docker:
	@for a in $(APPS); do docker build -f build/$$a/Dockerfile -t $$a:dev . || exit 1; done
