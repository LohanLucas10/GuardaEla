import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

const IS_WEB = Platform.OS === 'web';

export type PermissionFlag = 'granted' | 'denied' | 'undetermined';

export type PermissionsSnapshot = {
  foregroundLocation: PermissionFlag;
  backgroundLocation: PermissionFlag;
  notifications: PermissionFlag;
};

export type Readiness = {
  canStart: boolean;
  blockers: string[];
  warnings: string[];
};

export function evaluateReadiness(snap: PermissionsSnapshot): Readiness {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (snap.foregroundLocation !== 'granted') {
    blockers.push(
      'Localização em primeiro plano é obrigatória para que seus contatos saibam onde você está.',
    );
  }
  if (snap.foregroundLocation === 'granted' && snap.backgroundLocation !== 'granted') {
    warnings.push(
      'Sem localização em segundo plano, paramos de atualizar sua posição quando o app é fechado.',
    );
  }
  if (snap.notifications !== 'granted') {
    warnings.push(
      'Sem notificações, você não receberá lembretes para confirmar os checkpoints.',
    );
  }

  return { canStart: blockers.length === 0, blockers, warnings };
}

function toFlag(status: Location.PermissionStatus | Notifications.PermissionStatus): PermissionFlag {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

async function safeBackgroundStatus(): Promise<PermissionFlag> {
  if (IS_WEB) return 'granted';
  try {
    const bg = await Location.getBackgroundPermissionsAsync();
    return toFlag(bg.status);
  } catch {
    return 'denied';
  }
}

async function safeNotificationsStatus(): Promise<PermissionFlag> {
  try {
    const notif = await Notifications.getPermissionsAsync();
    if (notif.granted || notif.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
      return 'granted';
    }
    return notif.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return IS_WEB ? 'granted' : 'denied';
  }
}

async function readSnapshot(): Promise<PermissionsSnapshot> {
  const [fg, bg, notif] = await Promise.all([
    Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' as Location.PermissionStatus })),
    safeBackgroundStatus(),
    safeNotificationsStatus(),
  ]);
  return {
    foregroundLocation: toFlag(fg.status),
    backgroundLocation: bg,
    notifications: notif,
  };
}

export function usePermissions() {
  const [snapshot, setSnapshot] = useState<PermissionsSnapshot>({
    foregroundLocation: 'undetermined',
    backgroundLocation: 'undetermined',
    notifications: 'undetermined',
  });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const next = await readSnapshot();
    setSnapshot(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const requestAll = useCallback(async (): Promise<PermissionsSnapshot> => {
    const fg = await Location.requestForegroundPermissionsAsync().catch(
      () => ({ status: 'denied' as Location.PermissionStatus }),
    );
    let backgroundFlag: PermissionFlag = IS_WEB ? 'granted' : 'denied';
    if (!IS_WEB && fg.status === 'granted') {
      try {
        const bg = await Location.requestBackgroundPermissionsAsync();
        backgroundFlag = toFlag(bg.status);
      } catch {
        backgroundFlag = 'denied';
      }
    }
    let notifFlag: PermissionFlag = 'denied';
    try {
      const notif = await Notifications.requestPermissionsAsync();
      notifFlag =
        notif.granted || notif.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
          ? 'granted'
          : notif.canAskAgain
            ? 'undetermined'
            : 'denied';
    } catch {
      notifFlag = IS_WEB ? 'granted' : 'denied';
    }
    const next: PermissionsSnapshot = {
      foregroundLocation: toFlag(fg.status),
      backgroundLocation: backgroundFlag,
      notifications: notifFlag,
    };
    setSnapshot(next);
    return next;
  }, []);

  return {
    snapshot,
    loading,
    readiness: evaluateReadiness(snapshot),
    refresh,
    requestAll,
  };
}
