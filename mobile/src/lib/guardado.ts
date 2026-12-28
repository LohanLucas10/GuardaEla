import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const web = Platform.OS === 'web';
// Precisa abrir com a tela bloqueada, senão a localização para de sair.
const opcoes = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const comum = {
  ler: async <T>(chave: string): Promise<T | null> => {
    const v = await AsyncStorage.getItem('ge.' + chave).catch(() => null);
    return v ? (JSON.parse(v) as T) : null;
  },
  gravar: (chave: string, valor: unknown) => AsyncStorage.setItem('ge.' + chave, JSON.stringify(valor)),
  apagar: (chave: string) => AsyncStorage.removeItem('ge.' + chave),
};

/** Token e PINs. No navegador, que só serve de demonstração, cai no armazenamento comum. */
export const secreto = {
  ler: async <T>(chave: string): Promise<T | null> => {
    if (web) return comum.ler<T>(chave);
    const v = await SecureStore.getItemAsync('ge.' + chave, opcoes).catch(() => null);
    return v ? (JSON.parse(v) as T) : null;
  },
  gravar: (chave: string, valor: unknown) =>
    web ? comum.gravar(chave, valor) : SecureStore.setItemAsync('ge.' + chave, JSON.stringify(valor), opcoes),
  apagar: (chave: string) => (web ? comum.apagar(chave) : SecureStore.deleteItemAsync('ge.' + chave)),
};
