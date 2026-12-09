-- Row Level Security : PostgreSQL refuse toute ligne hors du tenant courant.
-- syndic_app n'est ni propriétaire des tables ni BYPASSRLS.

GRANT USAGE ON SCHEMA public TO syndic_app, syndic_platform;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'copropriete', 'staff_assignment', 'unit_group', 'lot', 'person', 'ownership',
    'fund_call', 'fund_call_line', 'installment_plan', 'installment',
    'receipt_sequence', 'payment', 'payment_allocation'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO syndic_app', t);
  END LOOP;
END $$;

-- Tenant : un utilisateur ne lit que sa propre société.
ALTER TABLE tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenant FOR SELECT USING (id = app_tenant_id());
GRANT SELECT ON tenant TO syndic_app;
GRANT UPDATE (branding, adresse) ON tenant TO syndic_app;
CREATE POLICY tenant_self_update ON tenant FOR UPDATE USING (id = app_tenant_id()) WITH CHECK (id = app_tenant_id());

-- Adhésions : celles du tenant courant, ou celles de l'utilisateur connecté (sélecteur d'espace).
ALTER TABLE membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_read ON membership FOR SELECT
  USING (tenant_id = app_tenant_id() OR user_account_id = app_user_id());
CREATE POLICY membership_write ON membership FOR INSERT WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY membership_update ON membership FOR UPDATE USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT, UPDATE ON membership TO syndic_app;

-- Comptes globaux : lus pour l'authentification, créés pour les copropriétaires invités.
GRANT SELECT, INSERT ON user_account TO syndic_app;
GRANT UPDATE (password_hash, nom, langue, telephone, totp_secret) ON user_account TO syndic_app;

-- Journal d'audit : ajout seul, lecture limitée au tenant.
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_insert ON audit_log FOR INSERT WITH CHECK (tenant_id IS NULL OR tenant_id = app_tenant_id());
CREATE POLICY audit_read ON audit_log FOR SELECT USING (tenant_id = app_tenant_id());
GRANT SELECT, INSERT ON audit_log TO syndic_app;

GRANT SELECT ON plan TO syndic_app;
GRANT EXECUTE ON FUNCTION uuid_generate_v7(), app_tenant_id(), app_user_id() TO syndic_app;

-- Console éditeur : rôle séparé qui contourne RLS, réservé à l'administration de la plateforme.
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO syndic_platform;
