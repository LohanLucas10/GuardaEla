import type { ExpoConfig } from 'expo/config';

// O nome e o ícone na tela do celular são escolhidos na hora de gerar o instalador:
// EXPO_PUBLIC_DISFARCE=nenhum | doces | restaurante
const disfarce = process.env.EXPO_PUBLIC_DISFARCE ?? 'nenhum';
const cara = {
  doces: { nome: 'Dona Nina', icone: 'doces', cor: '#F9C4D6' },
  restaurante: { nome: 'Cantina', icone: 'restaurante', cor: '#FFD9A8' },
  nenhum: { nome: 'GuardaEla', icone: 'guardaela', cor: '#C2185B' },
}[disfarce as 'doces' | 'restaurante' | 'nenhum'];

const config: ExpoConfig = {
  name: cara.nome,
  slug: 'guardaela',
  version: '0.2.0',
  scheme: 'guardaela',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: `./assets/icones/${cara.icone}.png`,
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.guardaela.app',
    infoPlist: { UIBackgroundModes: ['location'], ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: 'com.guardaela.app',
    versionCode: 2,
    adaptiveIcon: { foregroundImage: `./assets/icones/${cara.icone}-frente.png`, backgroundColor: cara.cor },
    allowBackup: false,
    permissions: ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION', 'POST_NOTIFICATIONS'],
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  web: { bundler: 'metro', output: 'single', favicon: `./assets/icones/${cara.icone}.png` },
  plugins: [
    ['expo-router', { root: 'src/app', asyncRoutes: false }],
    ['expo-secure-store', { configureAndroidBackup: true }],
    // Só o teste no emulador fala com servidor sem https.
    ...(process.env.TESTE_LOCAL ? ([['expo-build-properties', { android: { usesCleartextTraffic: true } }]] as [string, object][]) : []),
    'expo-image',
    'expo-status-bar',
    ['expo-notifications', { icon: './assets/icones/aviso.png', color: cara.cor }],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: 'Para acompanhar o seu pedido até o fim, mesmo com a tela bloqueada.',
        locationWhenInUsePermission: 'Para acompanhar o seu pedido.',
        isIosBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    ['expo-audio', { microphonePermission: 'Para gravar áudios nos seus registros.' }],
  ],
  // O teste no emulador digita o próprio servidor.
  extra: { servidor: process.env.TESTE_LOCAL ? '' : process.env.EXPO_PUBLIC_SERVIDOR || 'https://guardaela.lohanborges80.workers.dev' },
};
export default config;
