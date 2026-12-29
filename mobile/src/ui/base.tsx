import type { ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { LINHA, SUAVE, TEMAS, TINTA, type Tema } from '../lib/tema';
import { useEstado } from '../lib/estado';

export function useTema(): Tema {
  return TEMAS[useEstado().ajustes.disfarce];
}

export function T({ children, style, forte, suave, tam = 16, linhas, ...resto }: { children: ReactNode; style?: StyleProp<TextStyle>; forte?: boolean; suave?: boolean; tam?: number; linhas?: number; accessibilityRole?: 'header' | 'alert' }) {
  return (
    <Text {...resto} numberOfLines={linhas} maxFontSizeMultiplier={1.5} style={[{ fontSize: tam, lineHeight: Math.round(tam * (tam > 20 ? 1.2 : 1.4)), color: suave ? SUAVE : TINTA, fontWeight: forte ? '700' : '400' }, style]}>
      {children}
    </Text>
  );
}

export function Botao({ texto, aoTocar, tipo = 'cheio', cor, ocupado, desligado, style }: { texto: string; aoTocar: () => void; tipo?: 'cheio' | 'leve' | 'texto'; cor?: string; ocupado?: boolean; desligado?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTema();
  const c = cor ?? t.cor;
  const parado = ocupado || desligado;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: parado, busy: ocupado }} disabled={parado} onPress={aoTocar}
      style={({ pressed }) => [e.botao, tipo === 'cheio' && { backgroundColor: c }, tipo === 'leve' && { backgroundColor: '#fff', borderColor: LINHA, borderWidth: 1 }, tipo === 'texto' && { paddingHorizontal: 8 }, { opacity: desligado ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      {ocupado ? <ActivityIndicator color={tipo === 'cheio' ? '#fff' : c} /> : <T forte style={{ color: tipo === 'cheio' ? '#fff' : tipo === 'texto' ? c : TINTA, textAlign: 'center' }}>{texto}</T>}
    </Pressable>
  );
}

export function Campo({ rotulo, ajuda, ...p }: TextInputProps & { rotulo: string; ajuda?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T forte tam={15}>{rotulo}</T>
      <TextInput accessibilityLabel={rotulo} placeholderTextColor="#8A8093" {...p} style={[e.campo, p.multiline && { minHeight: 110, textAlignVertical: 'top' }, p.style]} />
      {ajuda ? <T suave tam={14}>{ajuda}</T> : null}
    </View>
  );
}

const icones = {
  volta: 'M15 5l-7 7 7 7',
  frente: 'M9 5l7 7-7 7',
  casa: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  sacola: 'M5 8h14l1 13H4zM9 8V6a3 3 0 016 0v2',
  pessoa: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6',
  pino: 'M12 21s7-6.500 7-12a7 7 0 10-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  relogio: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.500 2',
  certo: 'M5 12.500l4.500 4.500L19 7.500',
  fecha: 'M6 6l12 12M18 6L6 18',
  busca: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5',
} as const;
export function Icone({ nome, cor = TINTA, tam = 24 }: { nome: keyof typeof icones; cor?: string; tam?: number }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24" fill="none">
      <Path d={icones[nome]} stroke={cor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Tela({ titulo, aoVoltar, children, rolar = true, pe }: { titulo?: string; aoVoltar?: () => void; children: ReactNode; rolar?: boolean; pe?: ReactNode }) {
  const t = useTema();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.corFundo }}>
      {titulo ? (
        <View style={[e.topo, !aoVoltar && { paddingHorizontal: 20 }]}>
          {aoVoltar ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={aoVoltar} style={e.volta}>
              <Icone nome="volta" />
            </Pressable>
          ) : null}
          <T forte tam={20} accessibilityRole="header">{titulo}</T>
        </View>
      ) : null}
      {rolar ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets contentContainerStyle={e.miolo}>{children}</ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {pe ? <View style={e.pe}>{pe}</View> : null}
    </SafeAreaView>
  );
}

export function Folha({ aberta, fechar, children }: { aberta: boolean; fechar: () => void; children: ReactNode }) {
  return (
    <Modal visible={aberta} transparent animationType="slide" onRequestClose={fechar} statusBarTranslucent>
      <Pressable accessibilityLabel="Fechar" style={{ flex: 1, backgroundColor: '#231B2B80' }} onPress={fechar} />
      <SafeAreaView edges={['bottom']} style={e.folha}>{children}</SafeAreaView>
    </Modal>
  );
}

export const reais = (v: number) => 'R$ ' + v.toFixed(2).replace('.', ',');
export const hora = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const dia = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

export const e = StyleSheet.create({
  botao: { minHeight: 52, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  campo: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: '#CFC6D4', backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: TINTA },
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 16, gap: 4 },
  volta: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  miolo: { padding: 20, paddingTop: 12, gap: 18, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  pe: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: LINHA, backgroundColor: '#fff', gap: 8 },
  folha: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, gap: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  caixa: { backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: LINHA },
});
