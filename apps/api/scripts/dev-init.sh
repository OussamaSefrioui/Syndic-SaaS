#!/bin/sh
# Crée les rôles applicatifs dans le conteneur PostgreSQL de développement.
set -e
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v app_password=app-local -v platform_password=platform-local \
  -f /dev/stdin <<'SQL'
SELECT format('CREATE ROLE syndic_app LOGIN PASSWORD %L NOBYPASSRLS', :'app_password')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'syndic_app') \gexec
SELECT format('CREATE ROLE syndic_platform LOGIN PASSWORD %L BYPASSRLS', :'platform_password')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'syndic_platform') \gexec
SQL
