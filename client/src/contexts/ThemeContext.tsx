import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '@/services/api';

interface SettingsMap {
  [key: string]: string;
}

interface ThemeContextValue {
  theme: 'dark' | 'light';
  settings: SettingsMap;
  toggleTheme: () => void;
  setSetting: (key: string, value: string) => Promise<void>;
  reloadSettings: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [settings, setSettings] = useState<SettingsMap>({});

  const reloadSettings = useCallback(async () => {
    try {
      const rows = await api.get<Array<{ key: string; value: string }>>('/settings');
      const map: SettingsMap = {};
      rows.forEach((r) => (map[r.key] = r.value));
      setSettings(map);
      if (map.theme === 'claro' || map.theme === 'light') {
        setTheme('light');
        document.documentElement.classList.remove('dark');
      } else {
        setTheme('dark');
        document.documentElement.classList.add('dark');
      }
    } catch {
      // mantém o padrão
    }
  }, []);

  useEffect(() => {
    reloadSettings();
  }, [reloadSettings]);

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      await api.put('/settings/theme', { value: next === 'dark' ? 'escuro' : 'claro' });
      setSettings((s) => ({ ...s, theme: next === 'dark' ? 'escuro' : 'claro' }));
    } catch {
      /* mantém apenas local */
    }
  }, [theme]);

  const setSetting = useCallback(async (key: string, value: string) => {
    await api.put(`/settings/${key}`, { value });
    setSettings((s) => ({ ...s, [key]: value }));
  }, []);

  const value = useMemo(
    () => ({ theme, settings, toggleTheme, setSetting, reloadSettings }),
    [theme, settings, toggleTheme, setSetting, reloadSettings]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme precisa estar dentro de ThemeProvider');
  return ctx;
}
