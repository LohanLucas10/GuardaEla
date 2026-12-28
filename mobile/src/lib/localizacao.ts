import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import type { Ponto } from './api';

const TAREFA = 'pedido-em-andamento';
const web = Platform.OS === 'web';
let recebe: (p: Ponto[]) => Promise<void> = async () => undefined;
let vigia: Location.LocationSubscription | null = null;
let texto = '';

const ponto = (l: Location.LocationObject): Ponto => ({
  latitude: l.coords.latitude,
  longitude: l.coords.longitude,
  accuracy_m: l.coords.accuracy ?? null,
  recorded_at: new Date(l.timestamp).toISOString(),
});

// Fora de qualquer tela: o sistema chama isto mesmo com o app fechado.
if (!web) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREFA, async ({ data, error }) => {
    if (!error && data?.locations?.length) await recebe(data.locations.map(ponto));
  });
}

export const aoReceber = (f: (p: Ponto[]) => Promise<void>) => {
  recebe = f;
};

export async function podeLocalizar(): Promise<boolean> {
  return (await Location.getForegroundPermissionsAsync().catch(() => null))?.granted ?? false;
}

export async function pedirLocalizacao(): Promise<boolean> {
  const { granted } = await Location.requestForegroundPermissionsAsync().catch(() => ({ granted: false }));
  // No Android o serviço em primeiro plano dispensa a permissão "o tempo todo".
  if (granted && Platform.OS === 'ios') await Location.requestBackgroundPermissionsAsync().catch(() => undefined);
  return granted;
}

/** Rápido de propósito: o aviso não pode esperar o GPS. */
export async function ondeEstou(limiteMs = 2500): Promise<Ponto | null> {
  if (!(await podeLocalizar())) return null;
  const recente = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 200 }).catch(() => null);
  if (recente) return ponto(recente);
  return Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then(ponto, () => null),
    new Promise<null>((ok) => setTimeout(() => ok(null), limiteMs)),
  ]);
}

export async function ligar(titulo: string, corpo: string, cor: string) {
  if (!(await podeLocalizar())) return;
  if (web) {
    vigia ??= await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10_000 }, (l) => void recebe([ponto(l)]));
    return;
  }
  if (texto === corpo && (await Location.hasStartedLocationUpdatesAsync(TAREFA).catch(() => false))) return;
  texto = corpo;
  await Location.startLocationUpdatesAsync(TAREFA, {
    accuracy: Location.Accuracy.High,
    timeInterval: 10_000,
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.OtherNavigation,
    showsBackgroundLocationIndicator: false,
    foregroundService: { notificationTitle: titulo, notificationBody: corpo, notificationColor: cor, killServiceOnDestroy: false },
  });
}

export async function desligar() {
  texto = '';
  vigia?.remove();
  vigia = null;
  if (web) return;
  if (await Location.hasStartedLocationUpdatesAsync(TAREFA).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TAREFA).catch(() => undefined);
  }
}
