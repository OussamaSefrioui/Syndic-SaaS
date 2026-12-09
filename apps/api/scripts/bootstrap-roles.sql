-- À exécuter une fois en superutilisateur, avec psql -v app_password=... -v platform_password=...
-- Crée les rôles de connexion de l'application. Le propriétaire des tables (celui qui
-- lance les migrations) reste distinct de ces deux rôles.
SELECT format('CREATE ROLE syndic_app LOGIN PASSWORD %L NOBYPASSRLS', :'app_password')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'syndic_app') \gexec
SELECT format('CREATE ROLE syndic_platform LOGIN PASSWORD %L BYPASSRLS', :'platform_password')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'syndic_platform') \gexec
