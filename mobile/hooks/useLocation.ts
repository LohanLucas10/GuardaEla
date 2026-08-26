import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Coords = { latitude: number; longitude: number };

type LocationState = {
  permission: Location.PermissionStatus | null;
  coords: Coords | null;
  error: string | null;
};

export function useLocation(options?: { trackIntervalMs?: number; enabled?: boolean }) {
  const { trackIntervalMs = 15_000, enabled = false } = options ?? {};
  const [state, setState] = useState<LocationState>({
    permission: null,
    coords: null,
    error: null,
  });
  const watcher = useRef<Location.LocationSubscription | null>(null);

  const requestPermission = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    setState((prev) => ({ ...prev, permission: status }));
    return status === 'granted';
  }, []);

  const getOnce = useCallback(async (): Promise<Coords | null> => {
    const granted = await requestPermission();
    if (!granted) return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    setState((prev) => ({ ...prev, coords }));
    return coords;
  }, [requestPermission]);

  const onUpdate = useRef<((c: Coords) => void) | null>(null);

  useEffect(() => {
    if (!enabled) {
      watcher.current?.remove();
      watcher.current = null;
      return;
    }

    (async () => {
      const granted = await requestPermission();
      if (!granted) {
        setState((prev) => ({ ...prev, error: 'Permissão de localização negada.' }));
        return;
      }
      watcher.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: trackIntervalMs,
          distanceInterval: 5,
        },
        (pos) => {
          const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setState((prev) => ({ ...prev, coords }));
          onUpdate.current?.(coords);
        },
      );
    })();

    return () => {
      watcher.current?.remove();
      watcher.current = null;
    };
  }, [enabled, trackIntervalMs, requestPermission]);

  const subscribe = useCallback((cb: (c: Coords) => void) => {
    onUpdate.current = cb;
    return () => {
      onUpdate.current = null;
    };
  }, []);

  return { ...state, getOnce, requestPermission, subscribe };
}
