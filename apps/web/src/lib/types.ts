export interface Espace { membershipId: string; tenantId: string; type: string; role: string; societe: string; sousDomaine: string }
export interface Copropriete { id: string; nom: string; type: string; ville: string | null; adresse: string | null; titreFoncier: string | null }
export interface CoproprieteDetail extends Copropriete { groupes: { id: string; nom: string; type: string }[]; nombreLots: number; totalTantiemes: number }
export interface Lot {
  id: string; numero: string; type: string; superficie: string | null; etage: string | null; tantiemes: number; referencePaiement: string; unitGroupId: string | null;
  proprietaires: { personId: string; nom: string; prenom: string | null; quotePart: string }[];
}
export interface Appel {
  id: string; libelle: string; type: string; mode: string; cle: string; montantTotal: string; periodeDebut: string; periodeFin: string; statut: string;
  plan: { periodicite: string; nombreEcheances: number; premiereEcheance: string };
  lignes?: { id: string; lotId: string; numero: string; montant: string }[];
}
export interface SituationChiffres {
  appele: string; appeleEchu: string; encaisse: string; resteAPayer: string; montantEnRetard: string; tauxPaiement: number; joursRetardMax: number; echeancesImpayees: number;
  anciennete: { j0_30: string; j31_90: string; j91_180: string; plus180: string };
  prochaineEcheance: { date: string; montant: string } | null;
}
export interface SituationLot {
  lot: { id: string; numero: string; type: string; tantiemes: number; referencePaiement: string; coproprieteId: string };
  proprietaires: { id: string; nom: string; prenom: string | null }[];
  date: string;
  situation: SituationChiffres;
  echeances: { id: string; libelle: string; rang: number; dateEcheance: string; montant: string; montantPaye: string; resteDu: string; statut: string }[];
  encaissements: { id: string; date: string; mode: string; montant: string; numeroRecu: string; statut: string; reference: string | null }[];
}
export interface SituationCopro {
  copropriete: { id: string; nom: string };
  date: string;
  totaux: SituationChiffres & { nombreLots: number; lotsAJour: number; partLotsAJour: number };
  lots: { lotId: string; numero: string; type: string; proprietaire: string | null; situation: SituationChiffres }[];
}
