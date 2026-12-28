import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ajustar, useEstado } from '../lib/estado';
import { LINHA, TEMAS } from '../lib/tema';
import { Botao, Icone, T, Tela } from '../ui/base';

/** Ligar é rápido, porque pode ser com pressa. Desligar pede o PIN. */
export default function Disfarcar() {
  const { ajustes } = useEstado();
  const [qual, setQual] = useState(ajustes.loja);
  const liga = async (treinar: boolean) => {
    await ajustar({ disfarce: qual });
    router.dismissTo('/');
    if (treinar) router.push('/tutorial');
  };
  return (
    <Tela titulo="Disfarçar o app" aoVoltar={() => router.back()}
      pe={<><Botao cor={TEMAS[qual].cor} texto="Disfarçar e treinar" aoTocar={() => void liga(true)} /><Botao tipo="texto" texto="Disfarçar agora, sem treino" aoTocar={() => void liga(false)} /></>}>
      <T>O painel some e o app passa a parecer uma loja. Seus contatos, PINs e avisos continuam iguais.</T>
      {(['doces', 'restaurante'] as const).map((k) => {
        const t = TEMAS[k];
        const on = qual === k;
        return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setQual(k)} style={{ borderRadius: 18, borderWidth: 2, borderColor: on ? t.cor : LINHA, backgroundColor: t.corFundo, padding: 14, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T forte tam={19} style={{ color: t.corForte }}>{t.marca}</T>
                <T suave tam={15}>{k === 'doces' ? 'Doceria' : 'Restaurante'}</T>
              </View>
              {on ? <Icone nome="certo" cor={t.cor} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {t.pratos.slice(0, 4).map((p) => <Image key={p.id} source={p.foto} style={{ flex: 1, aspectRatio: 1, borderRadius: 12 }} />)}
            </View>
          </Pressable>
        );
      })}
      <T suave>Para voltar ao painel normal: aba Perfil, digite o seu PIN normal no campo de cupom e abra "Disfarce e tempo".</T>
    </Tela>
  );
}
