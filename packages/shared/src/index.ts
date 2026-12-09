import { z } from 'zod';

const montant = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === 'number' ? v.toFixed(2) : v.trim().replace(',', '.')))
  .refine((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v), 'Montant invalide (MAD, 2 décimales max)');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ');
const uuid = z.string().uuid();

export const TYPES_COPROPRIETE = ['immeuble', 'villas', 'multi_immeubles', 'parcelles', 'mixte', 'bureaux'] as const;
export const TYPES_GROUPE = ['batiment', 'tranche', 'bloc', 'parcelle', 'etage'] as const;
export const TYPES_LOT = ['appartement', 'villa', 'bureau', 'commerce', 'parking', 'cave', 'terrain'] as const;
export const TYPES_APPEL = ['budget', 'reserve', 'exceptionnel', 'frais_individuel'] as const;
export const PERIODICITES = ['ponctuelle', 'mensuelle', 'trimestrielle', 'semestrielle', 'annuelle', 'biennale'] as const;
export const MODES_PAIEMENT = ['carte', 'virement', 'cheque', 'especes', 'versement'] as const;
export const ROLES_PREDEFINIS = ['admin', 'gestionnaire', 'comptable', 'recouvrement', 'conseil_syndical', 'coproprietaire'] as const;

/* ---------- Authentification ---------- */
export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  tenantId: uuid.optional(),
});
export type LoginInput = z.infer<typeof LoginSchema>;

/* ---------- Plateforme : sociétés de gestion ---------- */
export const SocieteCreateSchema = z.object({
  raisonSociale: z.string().min(2).max(200),
  sousDomaine: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/, 'Sous-domaine invalide'),
  ice: z.string().regex(/^\d{15}$/, 'ICE : 15 chiffres').optional(),
  rc: z.string().max(50).optional(),
  identifiantFiscal: z.string().max(50).optional(),
  adresse: z.string().max(500).optional(),
  admin: z.object({
    email: z.string().email(),
    nom: z.string().min(1).max(200),
    password: z.string().min(12),
  }),
});
export type SocieteCreateInput = z.infer<typeof SocieteCreateSchema>;

export const BrandingSchema = z.object({
  couleurPrimaire: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  couleurSecondaire: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  logoUrl: z.string().url().optional(),
});

/* ---------- Référentiel ---------- */
export const CoproprieteCreateSchema = z.object({
  nom: z.string().min(2).max(200),
  type: z.enum(TYPES_COPROPRIETE),
  adresse: z.string().max(500).optional(),
  ville: z.string().max(100).optional(),
  titreFoncier: z.string().max(100).optional(),
  debutExercice: z.string().regex(/^\d{2}-\d{2}$/, 'Format MM-JJ').default('01-01'),
});
export type CoproprieteCreateInput = z.infer<typeof CoproprieteCreateSchema>;

export const GroupeCreateSchema = z.object({
  nom: z.string().min(1).max(100),
  type: z.enum(TYPES_GROUPE),
  parentId: uuid.optional(),
});

export const LotCreateSchema = z.object({
  numero: z.string().min(1).max(50),
  type: z.enum(TYPES_LOT),
  superficie: z.number().positive().optional(),
  etage: z.string().max(20).optional(),
  titreFoncier: z.string().max(100).optional(),
  tantiemes: z.number().int().positive(),
  groupeId: uuid.optional(),
});
export type LotCreateInput = z.infer<typeof LotCreateSchema>;

export const PersonneCreateSchema = z.object({
  type: z.enum(['physique', 'morale']).default('physique'),
  nom: z.string().min(1).max(200),
  prenom: z.string().max(200).optional(),
  email: z.string().email().optional(),
  telephone: z.string().max(30).optional(),
  adresse: z.string().max(500).optional(),
  langue: z.enum(['fr', 'ar', 'en']).default('fr'),
});
export type PersonneCreateInput = z.infer<typeof PersonneCreateSchema>;

export const ProprieteCreateSchema = z.object({
  personneId: uuid,
  lotId: uuid,
  quotePart: z.number().gt(0).max(1).default(1),
  dateDebut: isoDate,
});

export const MutationSchema = z.object({
  lotId: uuid,
  nouveauProprietaireId: uuid,
  dateMutation: isoDate,
});

/* ---------- Appels de fonds et échéanciers ---------- */
export const AppelCreateSchema = z
  .object({
    libelle: z.string().min(2).max(200),
    type: z.enum(TYPES_APPEL),
    mode: z.enum(['repartition', 'montant_par_lot']),
    montantGlobal: montant.optional(),
    montantParLot: montant.optional(),
    cle: z.enum(['tantiemes', 'parts_egales']).default('tantiemes'),
    lotIds: z.array(uuid).optional(),
    periodeDebut: isoDate,
    periodeFin: isoDate,
    plan: z.object({
      periodicite: z.enum(PERIODICITES),
      nombreEcheances: z.number().int().min(1).max(120),
      premiereEcheance: isoDate,
    }),
  })
  .refine((v) => (v.mode === 'repartition' ? !!v.montantGlobal : !!v.montantParLot), {
    message: 'montantGlobal requis en répartition, montantParLot sinon',
  });
export type AppelCreateInput = z.infer<typeof AppelCreateSchema>;

export const ReechelonnementSchema = z.object({
  lotId: uuid,
  echeanceIds: z.array(uuid).min(1),
  versements: z.array(z.object({ dateEcheance: isoDate, montant })).min(1),
  motif: z.string().max(500).optional(),
});
export type ReechelonnementInput = z.infer<typeof ReechelonnementSchema>;

/* ---------- Encaissements ---------- */
export const EncaissementCreateSchema = z.object({
  lotId: uuid,
  personneId: uuid.optional(),
  mode: z.enum(MODES_PAIEMENT),
  montant,
  dateEncaissement: isoDate,
  reference: z.string().max(100).optional(),
  imputations: z.array(z.object({ echeanceId: uuid, montant })).optional(),
});
export type EncaissementCreateInput = z.infer<typeof EncaissementCreateSchema>;

export const ContrePassationSchema = z.object({ motif: z.string().min(3).max(500) });
