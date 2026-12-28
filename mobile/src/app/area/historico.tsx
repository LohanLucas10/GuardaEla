import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import type { Pedido } from '../../lib/api';
import { api } from '../../lib/estado';
import { dia, e, hora, T, Tela } from '../../ui/base';

export default function Historico() {
  const [lista, setLista] = useState<Pedido[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => void api().historico().then(setLista, (x: Error) => setErro(x.message)), []);
  return (
    <Tela titulo="Histórico" aoVoltar={() => router.back()}>
      <T suave>Os lugares por onde você passou são apagados quando você encerra. Aqui fica só quando foi.</T>
      {erro ? <T>{erro}</T> : lista === null ? <ActivityIndicator /> : lista.length === 0 ? <T>Nenhum pedido de ajuda até hoje.</T> : null}
      {lista?.map((p) => (
        <View key={p.id} style={e.caixa}>
          <T forte>{`${dia(p.started_at)}, das ${hora(p.started_at)}${p.ended_at ? ` às ${hora(p.ended_at)}` : ' até agora'}`}</T>
          <T suave tam={15}>{p.missed_checkpoints ? `Ficou sem confirmar ${p.missed_checkpoints} vez${p.missed_checkpoints > 1 ? 'es' : ''}` : 'Confirmou todas as vezes'}</T>
        </View>
      ))}
    </Tela>
  );
}
