import { router } from 'expo-router';

import { T, Tela } from '../../ui/base';
import { Contatos } from '../../ui/Contatos';

export default function TelaContatos() {
  return (
    <Tela titulo="Contatos de confiança" aoVoltar={() => router.back()}>
      <T suave>O teste manda uma mensagem dizendo que está tudo bem. Vale fazer com cada pessoa.</T>
      <Contatos />
    </Tela>
  );
}
