-- Socle : extensions, rôles applicatifs, plateforme (sociétés, comptes, adhésions).
-- Les rôles syndic_app et syndic_platform sont créés par scripts/bootstrap-roles.sql
-- (mots de passe hors du code). Ce fichier est exécuté par le propriétaire du schéma.

CREATE EXTENSION IF NOT EXISTS citext;

-- UUID v7 (ordonné dans le temps) : PostgreSQL 16 ne le fournit pas nativement.
CREATE OR REPLACE FUNCTION uuid_generate_v7() RETURNS uuid
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  ts_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000);
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
BEGIN
  b := set_byte(b, 0, ((ts_ms >> 40) & 255)::int);
  b := set_byte(b, 1, ((ts_ms >> 32) & 255)::int);
  b := set_byte(b, 2, ((ts_ms >> 24) & 255)::int);
  b := set_byte(b, 3, ((ts_ms >> 16) & 255)::int);
  b := set_byte(b, 4, ((ts_ms >> 8) & 255)::int);
  b := set_byte(b, 5, (ts_ms & 255)::int);
  b := set_byte(b, 6, (get_byte(b, 6) & 15) | 112);  -- version 7
  b := set_byte(b, 8, (get_byte(b, 8) & 63) | 128);  -- variante RFC 4122
  RETURN encode(b, 'hex')::uuid;
END $$;

-- Tenant courant, posé par l'API avec SET LOCAL dans chaque transaction.
CREATE OR REPLACE FUNCTION app_tenant_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

/* ---------- Plateforme ---------- */

CREATE TABLE plan (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  code text NOT NULL UNIQUE,
  libelle text NOT NULL,
  max_coproprietes int,
  max_lots int,
  max_utilisateurs int,
  modules text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  raison_sociale text NOT NULL,
  sous_domaine citext NOT NULL UNIQUE,
  ice text,
  rc text,
  identifiant_fiscal text,
  adresse text,
  branding jsonb NOT NULL DEFAULT '{}',
  plan_id uuid REFERENCES plan(id),
  statut text NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif', 'suspendu', 'resilie')),
  database_url text, -- base dédiée optionnelle (gros client)
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_account (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  email citext NOT NULL UNIQUE,
  telephone text,
  password_hash text NOT NULL,
  nom text NOT NULL,
  langue text NOT NULL DEFAULT 'fr' CHECK (langue IN ('fr', 'ar', 'en')),
  is_platform_admin boolean NOT NULL DEFAULT false,
  totp_secret text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE membership (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  user_account_id uuid NOT NULL REFERENCES user_account(id),
  type text NOT NULL CHECK (type IN ('staff', 'coproprietaire', 'resident', 'fournisseur')),
  role text NOT NULL,
  personne_id uuid,
  statut text NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif', 'suspendu')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_account_id)
);

/* ---------- Journal d'audit (ajout seul) ---------- */

CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid REFERENCES tenant(id),
  user_account_id uuid,
  action text NOT NULL,
  entite text NOT NULL,
  entite_id uuid,
  avant jsonb,
  apres jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION interdire_modification() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La table % est en ajout seul', TG_TABLE_NAME;
END $$;

CREATE TRIGGER audit_log_immuable BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION interdire_modification();
