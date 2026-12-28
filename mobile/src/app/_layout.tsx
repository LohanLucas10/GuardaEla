import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { agora, carregar, tique, trancar, useEstado } from '../lib/estado';
import { TEMAS } from '../lib/tema';

export default function Raiz() {
  const { pronto, sessao, ajustes, curso } = useEstado();
  useEffect(() => {
    void carregar();
    const s = AppState.addEventListener('change', (a) => {
      if (a === 'active') void tique();
      // Saiu do app, a área protegida fecha e a tela volta para a vitrine.
      if (a === 'background' && agora().destrancado) {
        trancar();
        router.dismissTo('/');
      }
    });
    return () => s.remove();
  }, []);
  const fundo = TEMAS[ajustes.disfarce].corFundo;
  if (!pronto) return <View style={{ flex: 1, backgroundColor: fundo }} />;
  const livre = !!sessao && ajustes.preparado;
  const ocupada = !!curso && !curso.fimPendente;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: fundo }, animation: 'fade' }}>
        <Stack.Protected guard={!sessao}>
          <Stack.Screen name="entrar" />
        </Stack.Protected>
        <Stack.Protected guard={!!sessao && !ajustes.preparado}>
          <Stack.Screen name="preparo" />
        </Stack.Protected>
        <Stack.Protected guard={livre}>
          <Stack.Protected guard={!ocupada}>
            <Stack.Screen name="index" />
            <Stack.Screen name="pedidos" />
            <Stack.Screen name="perfil" />
            <Stack.Screen name="endereco" />
            <Stack.Screen name="area" />
            <Stack.Screen name="tutorial" />
            <Stack.Screen name="disfarcar" />
          </Stack.Protected>
          <Stack.Protected guard={ocupada}>
            <Stack.Screen name="pedido" options={{ gestureEnabled: false }} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
    </SafeAreaProvider>
  );
}
