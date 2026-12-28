import { router } from 'expo-router';

import { agora, trancar } from '../lib/estado';
import { Tutorial } from '../ui/Tutorial';

export default function TelaTutorial() {
  // Com a loja ligada, só se chega aqui pela parte escondida; ao sair, ela fecha.
  const sai = () => {
    if (agora().destrancado) trancar();
    router.dismissTo('/');
  };
  return <Tutorial aoTerminar={sai} aoSair={sai} fim="Voltar ao início" />;
}
