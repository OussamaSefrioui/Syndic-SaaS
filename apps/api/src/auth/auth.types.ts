export type TypeAdhesion = 'staff' | 'coproprietaire' | 'resident' | 'fournisseur';

export interface AuthContext {
  userId: string;
  tenantId: string;
  membershipId: string;
  type: TypeAdhesion;
  role: string;
  personneId: string | null;
  isPlatformAdmin: boolean;
}

export interface PlatformContext {
  userId: string;
  isPlatformAdmin: true;
}
