import { Image } from 'expo-image';
import { useMemo } from 'react';
import { View } from 'react-native';

import { Barra } from '../ui/Barra';
import { dia, e, reais, T, Tela, useTema } from '../ui/base';

/** Pedidos de enfeite. Nenhum deles tem relação com as emergências. */
export default function Pedidos() {
  const t = useTema();
  const lista = useMemo(
    () => ([[3, 0, 2], [11, 3, 1], [26, 4, 1]] as const).map(([dias, qual, n]) => ({ quando: new Date(Date.now() - dias * 86_400_000).toISOString(), prato: t.pratos[qual], n })),
    [t],
  );
  return (
    <View style={{ flex: 1 }}>
      <Tela titulo="Pedidos">
        {lista.map(({ quando, prato, n }) =>
          prato ? (
            <View key={quando} style={[e.caixa, { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }]}>
              <Image source={prato.foto} style={{ width: 64, height: 64, borderRadius: 12 }} />
              <View style={{ flex: 1 }}>
                <T forte>{`${n}x ${prato.nome}`}</T>
                <T suave tam={15}>{`Entregue em ${dia(quando)}`}</T>
                <T tam={15}>{reais(prato.preco * n + 6.9)}</T>
              </View>
            </View>
          ) : null,
        )}
      </Tela>
      <Barra />
    </View>
  );
}
