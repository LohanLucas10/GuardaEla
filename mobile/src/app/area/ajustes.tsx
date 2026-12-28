import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ajustar, useEstado } from '../../lib/estado';
import { LINHA } from '../../lib/tema';
import { Botao, T, Tela, useTema } from '../../ui/base';
import { EscolhaDisfarce } from '../../ui/EscolhaDisfarce';

export default function Ajustes() {
  const { ajustes } = useEstado();
  const t = useTema();
  return (
    <Tela titulo="Disfarce e tempo" aoVoltar={() => router.back()}>
      <T forte tam={18}>O que aparece no app</T>
      <EscolhaDisfarce />
      {t.loja ? <Botao tipo="leve" texto="Treinar com as palavras da loja" aoTocar={() => router.push('/tutorial')} /> : null}
      <T suave tam={15}>O nome e o ícone na tela do celular são os do instalador que você escolheu e não mudam por aqui.</T>
      <T forte tam={18}>Confirmar que estou bem a cada</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([5, 10, 15] as const).map((n) => {
          const on = ajustes.intervalo === n;
          return (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => void ajustar({ intervalo: n })} style={{ flex: 1, minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.cor : '#fff', borderWidth: 1, borderColor: on ? t.cor : LINHA }}>
              <T forte={on} style={{ color: on ? '#fff' : undefined }}>{`${n} min`}</T>
            </Pressable>
          );
        })}
      </View>
    </Tela>
  );
}
