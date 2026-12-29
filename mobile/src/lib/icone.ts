import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { Disfarce } from './tema';

const nativo = requireOptionalNativeModule<{ vestir(qual: Disfarce): Promise<boolean>; segurar?(): Promise<void> }>('Disfarce');

/** O que muda na tela do celular quando o disfarce liga. No navegador, nada. */
export const TROCA: 'tudo' | 'icone' | 'nada' = !nativo ? 'nada' : Platform.OS === 'android' ? 'tudo' : 'icone';

/** No meio de um pedido de ajuda o ícone fica como está, e muda quando o pedido acabar. */
export async function vestir(qual: Disfarce, emPedido: boolean) {
  try {
    await (emPedido ? nativo?.segurar?.() : nativo?.vestir(qual));
  } catch {
    // O ícone é um extra: se o aparelho recusar, o app por dentro continua disfarçado.
  }
}
