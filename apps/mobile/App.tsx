import { formatMAD, toCents } from '@syndic/finance';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { api, ErreurApi, Espace, Situation } from './src/api';
import { Cle, Langue, langueParDefaut, traduire } from './src/i18n';
import { stockage } from './src/stockage';
import { Bouton, C, Carte, Champ, s } from './src/ui';

type Ecran = { nom: 'chargement' } | { nom: 'login' } | { nom: 'espaces'; token: string; espaces: Espace[] } | { nom: 'accueil'; token: string; espace: Espace };

const dateFr = (iso: string, l: Langue) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(l === 'ar' ? 'ar-MA' : 'fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y!, m! - 1, d!)));
};

export default function App() {
  const [langue, setLangue] = useState<Langue>(langueParDefaut());
  const [ecran, setEcran] = useState<Ecran>({ nom: 'chargement' });
  const t = useCallback((c: Cle, v?: Record<string, string | number>) => traduire(langue, c, v), [langue]);

  useEffect(() => {
    (async () => {
      const l = await stockage.lire('langue');
      if (l === 'fr' || l === 'ar') setLangue(l);
      const token = await stockage.lire('token');
      const espace = await stockage.lire('espace');
      setEcran(token && espace ? { nom: 'accueil', token, espace: JSON.parse(espace) } : { nom: 'login' });
    })();
  }, []);

  const basculerLangue = async () => {
    const l = langue === 'fr' ? 'ar' : 'fr';
    setLangue(l);
    await stockage.ecrire('langue', l);
  };
  const ouvrir = async (token: string, espace: Espace) => {
    await stockage.ecrire('token', token);
    await stockage.ecrire('espace', JSON.stringify(espace));
    setEcran({ nom: 'accueil', token, espace });
  };
  const deconnecter = async () => {
    await stockage.effacer('token');
    await stockage.effacer('espace');
    setEcran({ nom: 'login' });
  };

  return (
    // La direction de mise en page suit la langue : l'arabe s'affiche de droite à gauche.
    <SafeAreaView style={{ flex: 1, backgroundColor: C.fond, direction: langue === 'ar' ? 'rtl' : 'ltr' }}>
      <StatusBar style="dark" />
      {ecran.nom === 'chargement' && <ActivityIndicator style={{ marginTop: 80 }} color={C.marque} />}
      {ecran.nom === 'login' && <Login t={t} basculer={basculerLangue} onOk={(token, courant, espaces) => (courant ? ouvrir(token, courant) : setEcran({ nom: 'espaces', token, espaces }))} />}
      {ecran.nom === 'espaces' && (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
          <Text style={s.titre}>{t('choisirEspace')}</Text>
          {ecran.espaces.map((e) => (
            <Bouton key={e.tenantId} secondaire titre={e.societe} onPress={async () => {
              const r = await api.choisirEspace(ecran.token, e.tenantId);
              await ouvrir(r.accessToken, r.espaceCourant);
            }} />
          ))}
        </ScrollView>
      )}
      {ecran.nom === 'accueil' && <Accueil t={t} langue={langue} token={ecran.token} espace={ecran.espace} basculer={basculerLangue} deconnecter={deconnecter} />}
    </SafeAreaView>
  );
}

type T = (c: Cle, v?: Record<string, string | number>) => string;

function Login({ t, basculer, onOk }: { t: T; basculer: () => void; onOk: (token: string, courant: Espace | null, espaces: Espace[]) => void }) {
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [erreur, setErreur] = useState<string>();
  const [enCours, setEnCours] = useState(false);
  const valider = async () => {
    setEnCours(true);
    setErreur(undefined);
    try {
      const r = await api.login(email.trim(), mdp);
      if (!r.espaceCourant && r.espaces.length === 0) throw new ErreurApi(401, '');
      onOk(r.accessToken, r.espaceCourant, r.espaces);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? t('identifiantsInvalides') : t('erreurReseau'));
    } finally {
      setEnCours(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 60 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
        <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: C.marque, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>S</Text>
        </View>
        <Pressable onPress={basculer}><Text style={{ color: C.marque, fontWeight: '600' }}>{t('langue')}</Text></Pressable>
      </View>
      <Text style={[s.titre, { marginBottom: 24 }]}>{t('connexion')}</Text>
      <Champ libelle={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Champ libelle={t('motDePasse')} value={mdp} onChangeText={setMdp} secureTextEntry autoComplete="password" />
      {erreur && <Text style={{ color: C.rouge, marginBottom: 12 }}>{erreur}</Text>}
      <Bouton titre={t('seConnecter')} onPress={valider} desactive={enCours || !email || !mdp} />
    </ScrollView>
  );
}

const COULEURS: Record<string, [string, string]> = {
  payee: ['#F0FDF4', C.vert], a_venir: ['#F5F5F4', '#57534E'], echue: ['#FEF2F2', C.rouge], reechelonnee: ['#EFF6FF', C.marque], annulee: ['#F5F5F4', C.doux],
};

function Accueil({ t, langue, token, espace, basculer, deconnecter }: { t: T; langue: Langue; token: string; espace: Espace; basculer: () => void; deconnecter: () => void }) {
  const [lots, setLots] = useState<Situation[]>();
  const [index, setIndex] = useState(0);
  const [onglet, setOnglet] = useState<'echeances' | 'recus'>('echeances');
  const [rafraichit, setRafraichit] = useState(false);
  const [infoPaiement, setInfoPaiement] = useState(false);
  const mad = (v: string) => formatMAD(toCents(v), langue);

  const charger = useCallback(async () => {
    try {
      setLots((await api.maSituation(token)).lots);
    } catch (e) {
      if (e instanceof ErreurApi && (e.status === 401 || e.status === 403)) deconnecter();
    }
  }, [token, deconnecter]);
  useEffect(() => void charger(), [charger]);

  if (!lots) return <ActivityIndicator style={{ marginTop: 80 }} color={C.marque} />;
  const sit = lots[index];
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}
      refreshControl={<RefreshControl refreshing={rafraichit} onRefresh={async () => { setRafraichit(true); await charger(); setRafraichit(false); }} />}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 16, fontWeight: '700' }}>{espace.societe}</Text>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <Pressable onPress={basculer}><Text style={{ color: C.marque, fontWeight: '600' }}>{t('langue')}</Text></Pressable>
          <Pressable onPress={deconnecter}><Text style={s.doux}>{t('deconnexion')}</Text></Pressable>
        </View>
      </View>

      {!sit ? <Text style={s.doux}>{t('aucunLot')}</Text> : (
        <>
          {lots.length > 1 && (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {lots.map((l, i) => (
                <Pressable key={l.lot.id} onPress={() => setIndex(i)} style={[s.carte, { paddingVertical: 8, paddingHorizontal: 14 }, i === index && { borderColor: C.marque }]}>
                  <Text style={{ fontWeight: '600', color: i === index ? C.marque : C.texte }}>{l.lot.numero}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Carte>
            <Text style={s.doux}>{t('lot')} {sit.lot.numero} · {t('resteAPayer')}</Text>
            <Text style={s.grand}>{mad(sit.situation.resteAPayer)}</Text>
            <Text style={{ marginTop: 6, color: sit.situation.joursRetardMax ? C.rouge : C.vert, fontWeight: '600' }}>
              {sit.situation.joursRetardMax ? `${t('enRetard')} : ${mad(sit.situation.montantEnRetard)} · ${t('joursRetard', { j: sit.situation.joursRetardMax })}` : t('aJour')}
            </Text>
            <View style={{ height: 1, backgroundColor: C.bord, marginVertical: 14 }} />
            <Text style={s.doux}>{t('prochaineEcheance')}</Text>
            <Text style={{ fontSize: 17, fontWeight: '600', marginTop: 2 }}>
              {sit.situation.prochaineEcheance ? `${mad(sit.situation.prochaineEcheance.montant)} · ${dateFr(sit.situation.prochaineEcheance.date, langue)}` : t('aucune')}
            </Text>
            <View style={{ marginTop: 16 }}><Bouton titre={t('payer')} onPress={() => setInfoPaiement((x) => !x)} /></View>
            {infoPaiement && (
              <View style={{ marginTop: 12, backgroundColor: '#EFF6FF', borderRadius: 10, padding: 12 }}>
                <Text style={{ color: '#1E3A8A' }}>{t('paiementBientot')}</Text>
                <Text style={{ marginTop: 8, color: '#1E3A8A' }}>{t('referenceVirement')} :</Text>
                <Text selectable style={{ fontSize: 20, fontWeight: '700', letterSpacing: 1, color: '#1E3A8A' }}>{sit.lot.referencePaiement}</Text>
              </View>
            )}
          </Carte>

          <View style={{ flexDirection: 'row', backgroundColor: '#ECEAE6', borderRadius: 10, padding: 3 }}>
            {(['echeances', 'recus'] as const).map((o) => (
              <Pressable key={o} onPress={() => setOnglet(o)} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: onglet === o ? '#fff' : 'transparent' }}>
                <Text style={{ fontWeight: '600' }}>{t(o)}</Text>
              </Pressable>
            ))}
          </View>

          <Carte style={{ paddingVertical: 4 }}>
            {(onglet === 'echeances' ? sit.echeances.length : sit.encaissements.length) === 0 && (
              <Text style={[s.doux, { paddingVertical: 14, textAlign: 'center' }]}>{t('aucune')}</Text>
            )}
            {onglet === 'echeances'
              ? sit.echeances.filter((e) => e.statut !== 'annulee').map((e) => {
                  const [bg, fg] = COULEURS[e.statut] ?? COULEURS.a_venir!;
                  return (
                    <View key={e.id} style={s.ligne}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '500' }}>{e.libelle}</Text>
                        <Text style={s.doux}>{dateFr(e.dateEcheance, langue)}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text style={{ fontWeight: '600' }}>{mad(e.statut === 'payee' ? e.montant : e.resteDu)}</Text>
                        <Text style={[s.pastille, { backgroundColor: bg, color: fg }]}>{t(`statut_${e.statut}` as Cle)}</Text>
                      </View>
                    </View>
                  );
                })
              : sit.encaissements.map((p) => (
                  <View key={p.id} style={s.ligne}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '500' }}>{t('recuNumero', { n: p.numeroRecu })}</Text>
                      <Text style={s.doux}>{dateFr(p.date, langue)} · {t(`mode_${p.mode}` as Cle)}</Text>
                    </View>
                    <Text style={{ fontWeight: '600', color: p.statut === 'valide' ? C.texte : C.doux }}>{mad(p.montant)}</Text>
                  </View>
                ))}
          </Carte>
        </>
      )}
    </ScrollView>
  );
}
