import { router, usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LINHA, SUAVE } from '../lib/tema';
import { Icone, T, useTema } from './base';

const ABAS = [['/', 'casa', 'Início'], ['/pedidos', 'sacola', 'Pedidos'], ['/perfil', 'pessoa', 'Perfil']] as const;
export function Barra() {
  const t = useTema();
  const aqui = usePathname();
  return (
    <SafeAreaView edges={['bottom']} style={{ backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: LINHA }}>
      <View style={{ flexDirection: 'row' }}>
        {ABAS.map(([rota, icone, nome]) => {
          const on = aqui === rota;
          return (
            <Pressable key={rota} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => (rota === '/' ? router.dismissTo('/') : aqui === '/' ? router.push(rota) : router.replace(rota))} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, gap: 2 }}>
              <Icone nome={icone} cor={on ? t.cor : SUAVE} />
              <T tam={13} forte={on} style={{ color: on ? t.corForte : SUAVE }}>{nome}</T>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
