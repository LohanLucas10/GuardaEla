import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { GRAVE, TINTA } from '../lib/tema';
import { T } from './base';

/** Teclado próprio: o do sistema sugere e guarda o que foi digitado. */
export function Pin({ tamanho, aoCompletar, erro, limpar }: { tamanho: number; aoCompletar: (pin: string) => void; erro?: string | null; limpar?: number }) {
  const [v, setV] = useState('');
  useEffect(() => setV(''), [limpar]);
  const toca = (d: string) => {
    if (d === '<') return setV(v.slice(0, -1));
    if (v.length >= tamanho) return;
    const novo = v + d;
    setV(novo);
    if (novo.length === tamanho) aoCompletar(novo);
  };
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <View accessibilityLabel={`${v.length} de ${tamanho} dígitos`} style={{ flexDirection: 'row', gap: 14, height: 20, alignItems: 'center' }}>
        {Array.from({ length: tamanho }, (_, i) => (
          <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: TINTA, backgroundColor: i < v.length ? TINTA : 'transparent' }} />
        ))}
      </View>
      <T tam={15} style={{ color: GRAVE, minHeight: 21 }}>{erro ?? ' '}</T>
      <View style={{ width: '100%', maxWidth: 330, gap: 8 }}>
        {['123', '456', '789', ' 0<'].map((l) => (
          <View key={l} style={{ flexDirection: 'row', gap: 8 }}>
            {l.split('').map((d) =>
              d === ' ' ? (
                <View key={d} style={{ flex: 1 }} />
              ) : (
                <Pressable key={d} accessibilityRole="button" accessibilityLabel={d === '<' ? 'Apagar' : d} onPress={() => toca(d)}
                  style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#E3DCE8' : '#F4F0F6' })}>
                  <T forte tam={d === '<' ? 16 : 22}>{d === '<' ? 'Apagar' : d}</T>
                </Pressable>
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  );
}
