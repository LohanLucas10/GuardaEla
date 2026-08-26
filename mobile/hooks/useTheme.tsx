import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { DISGUISES, THEMES, type DisguiseKey, type ThemeKey } from '../themes';

const THEME_KEY = 'guardaela.theme.v1';
const DISGUISE_KEY = 'guardaela.disguise.v1';

type ThemeContextValue = {
  themeKey: ThemeKey;
  disguiseKey: DisguiseKey;
  colors: typeof THEMES.dark;
  disguise: typeof DISGUISES.sos;
  setTheme: (key: ThemeKey) => Promise<void>;
  setDisguise: (key: DisguiseKey) => Promise<void>;
  isDark: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeKey, setThemeKey] = useState<ThemeKey>('dark');
  const [disguiseKey, setDisguiseKey] = useState<DisguiseKey>('sos');

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(THEME_KEY),
      AsyncStorage.getItem(DISGUISE_KEY),
    ]).then(([t, d]) => {
      if (t && t in THEMES) setThemeKey(t as ThemeKey);
      if (d && d in DISGUISES) setDisguiseKey(d as DisguiseKey);
    }).catch(() => undefined);
  }, []);

  const setTheme = useCallback(async (key: ThemeKey) => {
    setThemeKey(key);
    await AsyncStorage.setItem(THEME_KEY, key);
  }, []);

  const setDisguise = useCallback(async (key: DisguiseKey) => {
    setDisguiseKey(key);
    await AsyncStorage.setItem(DISGUISE_KEY, key);
  }, []);

  return (
    <ThemeContext.Provider value={{
      themeKey,
      disguiseKey,
      colors: THEMES[themeKey],
      disguise: DISGUISES[disguiseKey],
      setTheme,
      setDisguise,
      isDark: themeKey === 'dark' || themeKey === 'pink' || themeKey === 'blue',
    }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme deve ser usado dentro de ThemeProvider.');
  return ctx;
}
