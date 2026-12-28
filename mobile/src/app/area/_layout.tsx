import { Redirect, Stack } from 'expo-router';

import { useEstado } from '../../lib/estado';

export default function Area() {
  if (!useEstado().destrancado) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}
