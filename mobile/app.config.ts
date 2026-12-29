import type { ExpoConfig } from 'expo/config';

// É um app só. Quem troca o nome e o ícone junto com o disfarce é o plugins/caras.js com o modules/disfarce.
// "Nina" é o nome que o sistema mostra onde não dá para trocar: nas configurações, nas
// notificações do Android e embaixo do ícone no iPhone.
const config: ExpoConfig = {
  name: 'Nina',
  slug: 'guardaela',
  version: '0.3.0',
  scheme: 'guardaela',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icones/guardaela.png',
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.guardaela.app',
    infoPlist: { UIBackgroundModes: ['location'], ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: 'com.guardaela.app',
    icon: './assets/icones/doces.png',
    versionCode: 3,
    adaptiveIcon: { foregroundImage: './assets/icones/doces-frente.png', backgroundColor: '#F9C4D6' },
    allowBackup: false,
    permissions: ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION', 'POST_NOTIFICATIONS'],
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  web: { bundler: 'metro', output: 'single', name: 'GuardaEla', favicon: './assets/icones/guardaela.png' },
  plugins: [
    './plugins/caras.js',
    ['expo-router', { root: 'src/app', asyncRoutes: false }],
    ['expo-secure-store', { configureAndroidBackup: true }],
    // Só o teste no emulador fala com servidor sem https.
    ...(process.env.TESTE_LOCAL ? ([['expo-build-properties', { android: { usesCleartextTraffic: true } }]] as [string, object][]) : []),
    'expo-image',
    'expo-status-bar',
    ['expo-notifications', { icon: './assets/icones/aviso.png', color: '#E0447C' }],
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
