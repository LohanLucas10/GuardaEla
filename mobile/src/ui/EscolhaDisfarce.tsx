import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { ajustar, useEstado } from '../lib/estado';
import { LINHA, TEMAS, type Disfarce } from '../lib/tema';
import { Icone, T } from './base';

const OPCOES: [Disfarce, string, string][] = [
  ['nenhum', 'Painel normal', 'O GuardaEla como ele é, com o botão de emergência'],
  ['doces', 'Disfarce de doceria', 'Parece um app de donuts, bolos e brigadeiros'],
  ['restaurante', 'Disfarce de restaurante', 'Parece um app de pizza, massa e lanches'],
];
export function EscolhaDisfarce() {
  const { ajustes } = useEstado();
  return (
    <View style={{ gap: 10 }}>
      {OPCOES.map(([chave, nome, detalhe]) => {
        const on = ajustes.disfarce === chave;
        const t = TEMAS[chave];
        return (
          <Pressable key={chave} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => void ajustar({ disfarce: chave })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 16, backgroundColor: '#fff', borderWidth: 2, borderColor: on ? t.cor : LINHA }}>
            {t.loja ? <Image source={t.pratos[0]!.foto} style={{ width: 60, height: 60, borderRadius: 12 }} /> : <Image source={require('../../assets/icones/guardaela.png')} style={{ width: 60, height: 60, borderRadius: 12 }} />}
            <View style={{ flex: 1 }}>
              <T forte tam={17}>{nome}</T>
              <T suave tam={15}>{detalhe}</T>
            </View>
            {on ? <Icone nome="certo" cor={t.cor} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
