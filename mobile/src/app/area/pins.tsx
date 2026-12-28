import { router } from 'expo-router';

import { Tela } from '../../ui/base';
import { EscolhaPins } from '../../ui/EscolhaPins';

export default function TelaPins() {
  return (
    <Tela titulo="Trocar os PINs" aoVoltar={() => router.back()}>
      <EscolhaPins aoSalvar={() => router.back()} />
    </Tela>
  );
}
