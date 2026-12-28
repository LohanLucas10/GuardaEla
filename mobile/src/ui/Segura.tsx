import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { T, useTema } from './base';

const TEMPO = 2000;

/** Segurar por dois segundos dispara. Toque curto só avisa como funciona. */
export function Segura({ texto, segurando, aoCompletar, aoSoltar, redondo, detalhe }: { texto: string; segurando: string; aoCompletar: () => void; aoSoltar?: () => void; redondo?: boolean; detalhe?: string }) {
  const t = useTema();
  const p = useRef(new Animated.Value(0)).current;
  const feito = useRef(false);
  const [ap, setAp] = useState(false);
  const comeca = () => {
    feito.current = false;
    setAp(true);
    Animated.timing(p, { toValue: 1, duration: TEMPO, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return;
      feito.current = true;
      setAp(false);
      p.setValue(0);
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      aoCompletar();
    });
  };
  const solta = () => {
    if (feito.current) return;
    setAp(false);
    Animated.timing(p, { toValue: 0, duration: 180, useNativeDriver: false }).start();
    aoSoltar?.();
  };
  const forma: StyleProp<ViewStyle> = redondo ? { width: 220, height: 220, borderRadius: 110, alignSelf: 'center' } : { minHeight: 60, borderRadius: 16 };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={texto} accessibilityHint="Segure por dois segundos" accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={aoCompletar}
      onPressIn={comeca} onPressOut={solta} pressRetentionOffset={60}
      style={[forma, { backgroundColor: t.cor, overflow: 'hidden', justifyContent: 'center' }, Platform.OS === 'web' && ({ userSelect: 'none', touchAction: 'none', WebkitTouchCallout: 'none' } as object)]}>
      <Animated.View style={{ position: 'absolute', left: 0, bottom: 0, backgroundColor: t.corForte, ...(redondo ? { right: 0, height: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) } : { top: 0, width: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }) }} />
      <View style={{ flexDirection: redondo ? 'column' : 'row', justifyContent: detalhe && !redondo ? 'space-between' : 'center', alignItems: 'center', paddingHorizontal: 20, gap: 8 }}>
        <T forte tam={redondo ? 24 : 17} style={{ color: '#fff', textAlign: 'center' }}>{ap ? segurando : texto}</T>
        {detalhe ? <T forte={!redondo} tam={redondo ? 15 : 17} style={{ color: '#fff' }}>{detalhe}</T> : null}
      </View>
    </Pressable>
  );
}
