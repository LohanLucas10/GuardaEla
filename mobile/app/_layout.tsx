import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '../hooks/useAuth';
import { EmergencyProvider } from '../hooks/useEmergency';
import { ThemeProvider, useTheme } from '../hooks/useTheme';
import '../services/backgroundLocation';

function Gate() {
  const { user, ready } = useAuth();
  const { colors } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const onAuthRoute = segments[0] === 'auth';
    if (!user && !onAuthRoute) {
      router.replace('/auth/login');
    } else if (user && onAuthRoute) {
      router.replace('/');
    }
  }, [ready, user, segments, router]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bgElevated },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="auth/login" options={{ title: 'Entrar' }} />
      <Stack.Screen name="auth/register" options={{ title: 'Criar conta' }} />
      <Stack.Screen name="emergency/active" options={{ title: 'Emergência ativa', headerBackVisible: false }} />
      <Stack.Screen name="emergency/checkpoints" options={{ title: 'Checkpoints' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <EmergencyProvider>
            <Gate />
          </EmergencyProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
