import { sql } from 'drizzle-orm';
import { boolean, date, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Miroir Drizzle des migrations SQL (migrations/*.sql font foi, y compris RLS et triggers). */

const id = () => uuid('id').primaryKey().default(sql`uuid_generate_v7()`);
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const tenantId = () => uuid('tenant_id').notNull();
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });

export const tenant = pgTable('tenant', {
  id: id(),
  raisonSociale: text('raison_sociale').notNull(),
  sousDomaine: text('sous_domaine').notNull(),
  ice: text('ice'),
  rc: text('rc'),
  identifiantFiscal: text('identifiant_fiscal'),
  adresse: text('adresse'),
  branding: jsonb('branding').notNull().default({}),
  planId: uuid('plan_id'),
  statut: text('statut').notNull().default('actif'),
  createdAt: createdAt(),
});

export const userAccount = pgTable('user_account', {
  id: id(),
  email: text('email').notNull(),
  telephone: text('telephone'),
  passwordHash: text('password_hash').notNull(),
  nom: text('nom').notNull(),
  langue: text('langue').notNull().default('fr'),
  isPlatformAdmin: boolean('is_platform_admin').notNull().default(false),
  createdAt: createdAt(),
});

export const membership = pgTable('membership', {
  id: id(),
  tenantId: tenantId(),
  userAccountId: uuid('user_account_id').notNull(),
  type: text('type').notNull(),
  role: text('role').notNull(),
  personneId: uuid('personne_id'),
  statut: text('statut').notNull().default('actif'),
  createdAt: createdAt(),
});

export const auditLog = pgTable('audit_log', {
  id: id(),
  tenantId: uuid('tenant_id'),
  userAccountId: uuid('user_account_id'),
  action: text('action').notNull(),
  entite: text('entite').notNull(),
  entiteId: uuid('entite_id'),
  avant: jsonb('avant'),
  apres: jsonb('apres'),
  createdAt: createdAt(),
});

export const copropriete = pgTable('copropriete', {
  id: id(),
  tenantId: tenantId(),
  nom: text('nom').notNull(),
  type: text('type').notNull(),
  adresse: text('adresse'),
  ville: text('ville'),
  titreFoncier: text('titre_foncier'),
  debutExercice: text('debut_exercice').notNull().default('01-01'),
  settings: jsonb('settings').notNull().default({}),
  createdAt: createdAt(),
  createdBy: uuid('created_by'),
});

export const staffAssignment = pgTable('staff_assignment', {
  id: id(),
  tenantId: tenantId(),
  membershipId: uuid('membership_id').notNull(),
  coproprieteId: uuid('copropriete_id').notNull(),
  createdAt: createdAt(),
});

export const unitGroup = pgTable('unit_group', {
  id: id(),
  tenantId: tenantId(),
  coproprieteId: uuid('copropriete_id').notNull(),
  parentId: uuid('parent_id'),
  nom: text('nom').notNull(),
  type: text('type').notNull(),
  createdAt: createdAt(),
});

export const lot = pgTable('lot', {
  id: id(),
  tenantId: tenantId(),
  coproprieteId: uuid('copropriete_id').notNull(),
  unitGroupId: uuid('unit_group_id'),
  numero: text('numero').notNull(),
  type: text('type').notNull(),
  superficie: numeric('superficie', { precision: 10, scale: 2 }),
  etage: text('etage'),
  titreFoncier: text('titre_foncier'),
  tantiemes: integer('tantiemes').notNull(),
  referencePaiement: text('reference_paiement').notNull(),
  createdAt: createdAt(),
});

export const person = pgTable('person', {
  id: id(),
  tenantId: tenantId(),
  type: text('type').notNull().default('physique'),
  nom: text('nom').notNull(),
  prenom: text('prenom'),
  email: text('email'),
  telephone: text('telephone'),
  adresse: text('adresse'),
  langue: text('langue').notNull().default('fr'),
  userAccountId: uuid('user_account_id'),
  createdAt: createdAt(),
});

export const ownership = pgTable('ownership', {
  id: id(),
  tenantId: tenantId(),
  lotId: uuid('lot_id').notNull(),
  personId: uuid('person_id').notNull(),
  quotePart: numeric('quote_part', { precision: 5, scale: 4 }).notNull().default('1'),
  dateDebut: date('date_debut').notNull(),
  dateFin: date('date_fin'),
  createdAt: createdAt(),
});

export const fundCall = pgTable('fund_call', {
  id: id(),
  tenantId: tenantId(),
  coproprieteId: uuid('copropriete_id').notNull(),
  libelle: text('libelle').notNull(),
  type: text('type').notNull(),
  mode: text('mode').notNull(),
  cle: text('cle').notNull().default('tantiemes'),
  montantTotal: money('montant_total').notNull(),
  periodeDebut: date('periode_debut').notNull(),
  periodeFin: date('periode_fin').notNull(),
  plan: jsonb('plan').notNull(),
  statut: text('statut').notNull().default('brouillon'),
  emisAt: timestamp('emis_at', { withTimezone: true }),
  createdAt: createdAt(),
  createdBy: uuid('created_by'),
});

export const fundCallLine = pgTable('fund_call_line', {
  id: id(),
  tenantId: tenantId(),
  fundCallId: uuid('fund_call_id').notNull(),
  lotId: uuid('lot_id').notNull(),
  personId: uuid('person_id'),
  montant: money('montant').notNull(),
});

export const installmentPlan = pgTable('installment_plan', {
  id: id(),
  tenantId: tenantId(),
  lotId: uuid('lot_id').notNull(),
  origine: text('origine').notNull(),
  periodicite: text('periodicite'),
  nombreEcheances: integer('nombre_echeances').notNull(),
  motif: text('motif'),
  createdAt: createdAt(),
  createdBy: uuid('created_by'),
});

export const installment = pgTable('installment', {
  id: id(),
  tenantId: tenantId(),
  coproprieteId: uuid('copropriete_id').notNull(),
  lotId: uuid('lot_id').notNull(),
  planId: uuid('plan_id').notNull(),
  fundCallLineId: uuid('fund_call_line_id'),
  rang: integer('rang').notNull(),
  dateEcheance: date('date_echeance').notNull(),
  montant: money('montant').notNull(),
  montantPaye: money('montant_paye').notNull().default('0'),
  statut: text('statut').notNull().default('active'),
  remplaceeParPlanId: uuid('remplacee_par_plan_id'),
  createdAt: createdAt(),
});

export const receiptSequence = pgTable(
  'receipt_sequence',
  {
    tenantId: tenantId(),
    coproprieteId: uuid('copropriete_id').notNull(),
    annee: integer('annee').notNull(),
    dernier: integer('dernier').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.coproprieteId, t.annee] })],
);

export const payment = pgTable('payment', {
  id: id(),
  tenantId: tenantId(),
  coproprieteId: uuid('copropriete_id').notNull(),
  lotId: uuid('lot_id').notNull(),
  personId: uuid('person_id'),
  mode: text('mode').notNull(),
  montant: money('montant').notNull(),
  tropPercu: money('trop_percu').notNull().default('0'),
  dateEncaissement: date('date_encaissement').notNull(),
  reference: text('reference'),
  numeroRecu: text('numero_recu').notNull(),
  statut: text('statut').notNull().default('valide'),
  contrePasseId: uuid('contre_passe_id'),
  motif: text('motif'),
  createdAt: createdAt(),
  createdBy: uuid('created_by'),
});

export const paymentAllocation = pgTable('payment_allocation', {
  id: id(),
  tenantId: tenantId(),
  paymentId: uuid('payment_id').notNull(),
  installmentId: uuid('installment_id').notNull(),
  montant: money('montant').notNull(),
});
