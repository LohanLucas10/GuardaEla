import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { Disfarce } from './tema';

const nativo = requireOptionalNativeModule<{ vestir(qual: Disfarce): Promise<boolean>; vestido(): Promise<Disfarce> }>('Disfarce');

/** O que muda na tela do celular quando o disfarce liga. No navegador, nada. */
export const TROCA: 'tudo' | 'icone' | 'nada' = !nativo ? 'nada' : Platform.OS === 'android' ? 'tudo' : 'icone';

export async function vestir(qual: Disfarce) {
  try {
    await nativo?.vestir(qual);
  } catch {
    // O ícone é um extra: se o aparelho recusar, o app por dentro continua disfarçado.
  }
}
