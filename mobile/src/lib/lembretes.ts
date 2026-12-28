import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const celular = Platform.OS !== 'web';
let ultimo = '';

if (celular) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function pedirNotificacoes(): Promise<boolean> {
  if (!celular) return true;
  if (Platform.OS === 'android') {
    // Nome neutro: ele aparece nas configurações do aparelho.
    await Notifications.setNotificationChannelAsync('pedidos', {
      name: 'Pedidos',
      importance: Notifications.AndroidImportance.HIGH,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  }
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Um lembrete perto da hora e outro na hora, com as palavras do disfarce. */
export async function agendarLembretes(ate: string | null, titulo: string, corpo: string) {
  if (!celular || ultimo === (ate ?? '')) return;
  ultimo = ate ?? '';
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  await Notifications.dismissAllNotificationsAsync().catch(() => undefined);
  if (!ate) return;
  const fim = Date.parse(ate);
  for (const antes of [90_000, 20_000]) {
    if (fim - antes < Date.now() + 2000) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: titulo, body: corpo, sound: false },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(fim - antes), channelId: 'pedidos' },
    }).catch(() => undefined);
  }
}
