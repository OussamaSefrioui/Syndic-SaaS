-- Référentiel copropriété, personnes, appels de fonds, échéances, encaissements.
-- Toutes les tables métier portent tenant_id et sont protégées par RLS.

CREATE TABLE copropriete (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  nom text NOT NULL,
  type text NOT NULL CHECK (type IN ('immeuble', 'villas', 'multi_immeubles', 'parcelles', 'mixte', 'bureaux')),
  adresse text,
  ville text,
  titre_foncier text,
  debut_exercice text NOT NULL DEFAULT '01-01',
  syndicat_parent_id uuid REFERENCES copropriete(id),
  settings jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX ON copropriete (tenant_id);

CREATE TABLE staff_assignment (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  membership_id uuid NOT NULL REFERENCES membership(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (membership_id, copropriete_id)
);

CREATE TABLE unit_group (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  parent_id uuid REFERENCES unit_group(id),
  nom text NOT NULL,
  type text NOT NULL CHECK (type IN ('batiment', 'tranche', 'bloc', 'parcelle', 'etage')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON unit_group (copropriete_id);

CREATE TABLE lot (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  unit_group_id uuid REFERENCES unit_group(id),
  numero text NOT NULL,
  type text NOT NULL CHECK (type IN ('appartement', 'villa', 'bureau', 'commerce', 'parking', 'cave', 'terrain')),
  superficie numeric(10,2),
  etage text,
  titre_foncier text,
  tantiemes int NOT NULL CHECK (tantiemes > 0),
  reference_paiement text NOT NULL,
  custom_fields jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (copropriete_id, numero),
  UNIQUE (tenant_id, reference_paiement)
);

CREATE TABLE person (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  type text NOT NULL DEFAULT 'physique' CHECK (type IN ('physique', 'morale')),
  nom text NOT NULL,
  prenom text,
  email citext,
  telephone text,
  adresse text,
  langue text NOT NULL DEFAULT 'fr',
  cin_chiffree bytea,
  user_account_id uuid REFERENCES user_account(id),
  custom_fields jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON person (tenant_id);

ALTER TABLE membership ADD CONSTRAINT membership_personne_fk FOREIGN KEY (personne_id) REFERENCES person(id);

CREATE TABLE ownership (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  lot_id uuid NOT NULL REFERENCES lot(id),
  person_id uuid NOT NULL REFERENCES person(id),
  quote_part numeric(5,4) NOT NULL DEFAULT 1 CHECK (quote_part > 0 AND quote_part <= 1),
  date_debut date NOT NULL,
  date_fin date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (date_fin IS NULL OR date_fin >= date_debut)
);
CREATE INDEX ON ownership (lot_id);
CREATE INDEX ON ownership (person_id);

/* ---------- Appels de fonds ---------- */

CREATE TABLE fund_call (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  libelle text NOT NULL,
  type text NOT NULL CHECK (type IN ('budget', 'reserve', 'exceptionnel', 'frais_individuel')),
  mode text NOT NULL CHECK (mode IN ('repartition', 'montant_par_lot')),
  cle text NOT NULL DEFAULT 'tantiemes' CHECK (cle IN ('tantiemes', 'parts_egales')),
  montant_total numeric(14,2) NOT NULL CHECK (montant_total >= 0),
  periode_debut date NOT NULL,
  periode_fin date NOT NULL,
  plan jsonb NOT NULL,
  statut text NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'emis', 'annule')),
  emis_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX ON fund_call (copropriete_id);

CREATE TABLE fund_call_line (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  fund_call_id uuid NOT NULL REFERENCES fund_call(id),
  lot_id uuid NOT NULL REFERENCES lot(id),
  person_id uuid REFERENCES person(id),
  montant numeric(14,2) NOT NULL CHECK (montant >= 0),
  UNIQUE (fund_call_id, lot_id)
);

CREATE TABLE installment_plan (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  lot_id uuid NOT NULL REFERENCES lot(id),
  origine text NOT NULL CHECK (origine IN ('appel', 'reechelonnement', 'solde_ouverture')),
  periodicite text,
  nombre_echeances int NOT NULL,
  motif text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE TABLE installment (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  lot_id uuid NOT NULL REFERENCES lot(id),
  plan_id uuid NOT NULL REFERENCES installment_plan(id),
  fund_call_line_id uuid REFERENCES fund_call_line(id),
  rang int NOT NULL,
  date_echeance date NOT NULL,
  montant numeric(14,2) NOT NULL CHECK (montant > 0),
  montant_paye numeric(14,2) NOT NULL DEFAULT 0 CHECK (montant_paye >= 0),
  statut text NOT NULL DEFAULT 'active' CHECK (statut IN ('active', 'reechelonnee', 'annulee')),
  remplacee_par_plan_id uuid REFERENCES installment_plan(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (montant_paye <= montant)
);
CREATE INDEX ON installment (lot_id, date_echeance);
CREATE INDEX ON installment (copropriete_id, date_echeance);

/* ---------- Encaissements ---------- */

CREATE TABLE receipt_sequence (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  annee int NOT NULL,
  dernier int NOT NULL DEFAULT 0,
  PRIMARY KEY (copropriete_id, annee)
);

CREATE TABLE payment (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  copropriete_id uuid NOT NULL REFERENCES copropriete(id),
  lot_id uuid NOT NULL REFERENCES lot(id),
  person_id uuid REFERENCES person(id),
  mode text NOT NULL CHECK (mode IN ('carte', 'virement', 'cheque', 'especes', 'versement')),
  montant numeric(14,2) NOT NULL,
  trop_percu numeric(14,2) NOT NULL DEFAULT 0,
  date_encaissement date NOT NULL,
  reference text,
  numero_recu text NOT NULL,
  statut text NOT NULL DEFAULT 'valide' CHECK (statut IN ('valide', 'contre_passe', 'contre_passation')),
  contre_passe_id uuid REFERENCES payment(id),
  motif text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  UNIQUE (copropriete_id, numero_recu)
);
CREATE INDEX ON payment (lot_id);

CREATE TABLE payment_allocation (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  payment_id uuid NOT NULL REFERENCES payment(id),
  installment_id uuid NOT NULL REFERENCES installment(id),
  montant numeric(14,2) NOT NULL -- négatif pour une contre-passation
);
CREATE INDEX ON payment_allocation (installment_id);

-- Un encaissement n'est jamais supprimé ; seul son statut peut passer à « contre_passe ».
CREATE OR REPLACE FUNCTION payment_protection() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un encaissement ne peut pas être supprimé ; utilisez une contre-passation';
  END IF;
  IF NEW.montant <> OLD.montant OR NEW.lot_id <> OLD.lot_id OR NEW.numero_recu <> OLD.numero_recu
     OR NEW.date_encaissement <> OLD.date_encaissement OR NEW.mode <> OLD.mode THEN
    RAISE EXCEPTION 'Un encaissement validé est immuable ; utilisez une contre-passation';
  END IF;
  IF NOT (OLD.statut = 'valide' AND NEW.statut = 'contre_passe') THEN
    RAISE EXCEPTION 'Transition de statut interdite : % -> %', OLD.statut, NEW.statut;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payment_immuable BEFORE UPDATE OR DELETE ON payment
  FOR EACH ROW EXECUTE FUNCTION payment_protection();
CREATE TRIGGER payment_allocation_immuable BEFORE UPDATE OR DELETE ON payment_allocation
  FOR EACH ROW EXECUTE FUNCTION interdire_modification();
