import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Jeton et préférences : trousseau sécurisé sur mobile, localStorage pour l'aperçu web. */
export const stockage = {
  async lire(cle: string): Promise<string | null> {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(cle) ?? null;
    return SecureStore.getItemAsync(cle);
  },
  async ecrire(cle: string, valeur: string): Promise<void> {
    if (Platform.OS === 'web') return void globalThis.localStorage?.setItem(cle, valeur);
    await SecureStore.setItemAsync(cle, valeur);
  },
  async effacer(cle: string): Promise<void> {
    if (Platform.OS === 'web') return void globalThis.localStorage?.removeItem(cle);
    await SecureStore.deleteItemAsync(cle);
  },
};
