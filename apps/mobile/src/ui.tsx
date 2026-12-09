import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewProps } from 'react-native';

export const C = { marque: '#1D63D6', fond: '#F7F6F3', bord: '#E7E5E4', texte: '#1C1917', doux: '#78716C', rouge: '#DC2626', vert: '#15803D' };

export function Carte(p: ViewProps) {
  return <View {...p} style={[s.carte, p.style]} />;
}

export function Bouton({ titre, onPress, secondaire, desactive }: { titre: string; onPress: () => void; secondaire?: boolean; desactive?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={desactive} onPress={onPress}
      style={({ pressed }) => [s.bouton, secondaire && s.boutonSecondaire, (pressed || desactive) && { opacity: 0.6 }]}>
      <Text style={[s.boutonTexte, secondaire && { color: C.texte }]}>{titre}</Text>
    </Pressable>
  );
}

export function Champ(p: TextInputProps & { libelle: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.libelle}>{p.libelle}</Text>
      <TextInput placeholderTextColor={C.doux} {...p} style={s.champ} />
    </View>
  );
}

export const s = StyleSheet.create({
  carte: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.bord, padding: 16 },
  bouton: { backgroundColor: C.marque, borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
  boutonSecondaire: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.bord },
  boutonTexte: { color: '#fff', fontWeight: '600', fontSize: 16 },
  libelle: { fontSize: 14, fontWeight: '500', color: '#44403C', marginBottom: 6, textAlign: 'auto' },
  champ: { borderWidth: 1, borderColor: '#D6D3D1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, backgroundColor: '#fff' },
  titre: { fontSize: 24, fontWeight: '700', color: C.texte },
  doux: { color: C.doux, fontSize: 13 },
  grand: { fontSize: 30, fontWeight: '700', color: C.texte, marginTop: 4 },
  ligne: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F0EE' },
  pastille: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, fontSize: 12, fontWeight: '600', overflow: 'hidden' },
});
