import { getLocales } from 'expo-localization';

export type Langue = 'fr' | 'ar';

const fr = {
  connexion: 'Connexion', email: 'Email', motDePasse: 'Mot de passe', seConnecter: 'Se connecter',
  identifiantsInvalides: 'Identifiants invalides', erreurReseau: 'Serveur injoignable',
  choisirEspace: 'Choisir un espace', resteAPayer: 'Reste à payer', enRetard: 'En retard',
  prochaineEcheance: 'Prochaine échéance', aucune: 'Aucune', payer: 'Payer',
  paiementBientot: 'Le paiement par carte arrive bientôt. En attendant, réglez par virement avec la référence ci-dessous.',
  referenceVirement: 'Référence de virement', echeances: 'Échéances', recus: 'Reçus', aucunLot: 'Aucun lot rattaché à votre compte.',
  deconnexion: 'Déconnexion', langue: 'العربية', lot: 'Lot', joursRetard: '{j} jours de retard', aJour: 'À jour',
  statut_a_venir: 'À venir', statut_echue: 'Échue', statut_payee: 'Payée', statut_reechelonnee: 'Rééchelonnée', statut_annulee: 'Annulée',
  recuNumero: 'Reçu n° {n}', mode_carte: 'Carte', mode_virement: 'Virement', mode_cheque: 'Chèque', mode_especes: 'Espèces', mode_versement: 'Versement',
};

const ar: typeof fr = {
  connexion: 'تسجيل الدخول', email: 'البريد الإلكتروني', motDePasse: 'كلمة المرور', seConnecter: 'دخول',
  identifiantsInvalides: 'بيانات الدخول غير صحيحة', erreurReseau: 'تعذر الاتصال بالخادم',
  choisirEspace: 'اختيار الفضاء', resteAPayer: 'الباقي للأداء', enRetard: 'المتأخر',
  prochaineEcheance: 'القسط القادم', aucune: 'لا يوجد', payer: 'أداء',
  paiementBientot: 'الأداء بالبطاقة متاح قريبا. في الأثناء، يمكنكم الأداء بتحويل مع ذكر المرجع أدناه.',
  referenceVirement: 'مرجع التحويل', echeances: 'الأقساط', recus: 'الوصولات', aucunLot: 'لا يوجد جزء مرتبط بحسابك.',
  deconnexion: 'تسجيل الخروج', langue: 'Français', lot: 'الجزء', joursRetard: 'تأخر {j} يوم', aJour: 'سليم',
  statut_a_venir: 'قادم', statut_echue: 'مستحق', statut_payee: 'مؤدى', statut_reechelonnee: 'مُعاد جدولته', statut_annulee: 'ملغى',
  recuNumero: 'وصل رقم {n}', mode_carte: 'بطاقة', mode_virement: 'تحويل', mode_cheque: 'شيك', mode_especes: 'نقدا', mode_versement: 'إيداع',
};

export const MESSAGES = { fr, ar };
export type Cle = keyof typeof fr;

export function langueParDefaut(): Langue {
  return getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'fr';
}

export function traduire(langue: Langue, cle: Cle, vars: Record<string, string | number> = {}): string {
  return MESSAGES[langue][cle].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
