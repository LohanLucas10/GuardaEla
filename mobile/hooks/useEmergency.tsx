import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { api, ApiError, type EmergencyDTO, type ResendAlertResponse } from '../services/api';
import { shouldPushFromForeground } from '../services/locationPushPolicy';
import {
  requestBackgroundPermission,
  startBackgroundLocation,
  stopBackgroundLocation,
} from '../services/backgroundLocation';
import {
  cancelCheckpointReminders,
  ensureNotificationsReady,
  scheduleCheckpointReminders,
} from '../services/notifications';
import { useAuth } from './useAuth';
import { useLocation, type Coords } from './useLocation';

const POLL_INTERVAL_MS = 15_000;
const LOCATION_PUSH_INTERVAL_MS = 15_000;

type StartInput = {
  pin: string;
  intervalMinutes: 5 | 10 | 15;
  destination?: Coords;
};

type EmergencyState = {
  event: EmergencyDTO | null;
  loading: boolean;
  error: string | null;
  lastLocation: Coords | null;
  start: (input: StartInput) => Promise<EmergencyDTO>;
  end: (pin: string) => Promise<void>;
  confirmCheckpoint: () => Promise<void>;
  resendInitialAlert: () => Promise<ResendAlertResponse>;
  refresh: () => Promise<void>;
};

const EmergencyContext = createContext<EmergencyState | null>(null);

export function EmergencyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [event, setEvent] = useState<EmergencyDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const active = event !== null && event.status !== 'resolved' && event.ended_at === null;
  const location = useLocation({
    enabled: active,
    trackIntervalMs: LOCATION_PUSH_INTERVAL_MS,
  });
  const lastPushRef = useRef<number>(0);
  const bgRunningRef = useRef<boolean>(false);

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const next = await api.getActive();
      setEvent(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao consultar emergência.');
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setEvent(null);
      return;
    }
    void refresh();
  }, [user, refresh]);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [active, refresh]);

  useEffect(() => {
    if (!active) {
      bgRunningRef.current = false;
      stopBackgroundLocation().catch((err) => console.warn('stopBackgroundLocation', err));
      return;
    }
    let cancelled = false;
    (async () => {
      const granted = await requestBackgroundPermission();
      if (cancelled || !granted) return;
      try {
        await startBackgroundLocation();
        bgRunningRef.current = true;
      } catch (err) {
        console.warn('startBackgroundLocation', err);
      }
    })();
    return () => {
      cancelled = true;
      bgRunningRef.current = false;
      stopBackgroundLocation().catch((err) => console.warn('stopBackgroundLocation', err));
    };
  }, [active]);

  const nextCheckpointAt = useMemo(() => {
    if (!event) return null;
    const next = event.checkpoints
      .filter((c) => c.confirmed_at === null && !c.escalated)
      .sort((a, b) => a.expected_at.localeCompare(b.expected_at))[0];
    return next?.expected_at ?? null;
  }, [event]);

  useEffect(() => {
    if (!active) {
      cancelCheckpointReminders().catch((err) => console.warn('cancelCheckpointReminders', err));
      return;
    }
    let cancelled = false;
    (async () => {
      const granted = await ensureNotificationsReady();
      if (cancelled || !granted) return;
      await scheduleCheckpointReminders(nextCheckpointAt).catch((err) =>
        console.warn('scheduleCheckpointReminders', err),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [active, nextCheckpointAt]);

  useEffect(() => {
    if (!active) return;
    return location.subscribe((coords) => {
      const now = Date.now();
      const ok = shouldPushFromForeground({
        bgRunning: bgRunningRef.current,
        lastPushAt: lastPushRef.current,
        now,
        minIntervalMs: LOCATION_PUSH_INTERVAL_MS,
      });
      if (!ok) return;
      lastPushRef.current = now;
      api.pushLocation(coords.latitude, coords.longitude).catch((err) => {
        if (err instanceof ApiError && err.status === 404) return;
        console.warn('location push failed', err);
      });
    });
  }, [active, location]);

  useEffect(() => {
    if (!user) return;
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state !== 'active') return;
      lastPushRef.current = 0;
      void refresh();
    });
    return () => sub.remove();
  }, [user, refresh]);

  const start = useCallback<EmergencyState['start']>(async ({ pin, intervalMinutes, destination }) => {
    setLoading(true);
    setError(null);
    try {
      const coords = await location.getOnce();
      const payload: Parameters<typeof api.startEmergency>[0] = {
        end_pin: pin,
        checkpoint_interval_minutes: intervalMinutes,
      };
      if (coords?.latitude !== undefined) payload.initial_latitude = coords.latitude;
      if (coords?.longitude !== undefined) payload.initial_longitude = coords.longitude;
      if (destination?.latitude !== undefined) payload.destination_latitude = destination.latitude;
      if (destination?.longitude !== undefined) payload.destination_longitude = destination.longitude;
      const next = await api.startEmergency(payload);
      setEvent(next);
      return next;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao iniciar emergência.';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [location]);

  const end = useCallback<EmergencyState['end']>(async (pin) => {
    setLoading(true);
    setError(null);
    try {
      const next = await api.endEmergency(pin);
      setEvent(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao encerrar emergência.';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const confirmCheckpoint = useCallback<EmergencyState['confirmCheckpoint']>(async () => {
    try {
      const next = await api.confirmCheckpoint();
      setEvent(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao confirmar checkpoint.');
      throw err;
    }
  }, []);

  const resendInitialAlert = useCallback<EmergencyState['resendInitialAlert']>(async () => {
    try {
      const result = await api.resendInitialAlert();
      await refresh();
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao reenviar alertas.');
      throw err;
    }
  }, [refresh]);

  const value = useMemo<EmergencyState>(
    () => ({
      event,
      loading,
      error,
      lastLocation: location.coords,
      start,
      end,
      confirmCheckpoint,
      resendInitialAlert,
      refresh,
    }),
    [event, loading, error, location.coords, start, end, confirmCheckpoint, resendInitialAlert, refresh],
  );

  return <EmergencyContext.Provider value={value}>{children}</EmergencyContext.Provider>;
}

export function useEmergency(): EmergencyState {
  const ctx = useContext(EmergencyContext);
  if (!ctx) throw new Error('useEmergency deve ser usado dentro de EmergencyProvider.');
  return ctx;
}
