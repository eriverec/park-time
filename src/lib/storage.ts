import {
  DEFAULT_PRESETS,
  type ActiveParkingSession,
  type ParkingHistoryItem,
  type ParkingRatePreset,
} from "./parking";

const KEYS = {
  presets: "parktime_ec_presets_v1",
  selectedPresetId: "parktime_ec_selected_preset_v1",
  activeSession: "parktime_ec_active_session_v1",
  history: "parktime_ec_history_v1",
  theme: "parktime_ec_theme_v1",
  soundAlert: "parktime_ec_sound_alert_v1",
} as const;

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignorar errores de cuota o modo privado restringido
  }
}

export function loadPresets(): ParkingRatePreset[] {
  const stored = safeRead<ParkingRatePreset[]>(KEYS.presets, DEFAULT_PRESETS);
  return Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_PRESETS;
}

export function savePresets(presets: ParkingRatePreset[]): void {
  safeWrite(KEYS.presets, presets);
}

export function loadSelectedPresetId(presets: ParkingRatePreset[]): string {
  const stored = safeRead<string | null>(KEYS.selectedPresetId, null);
  if (stored && presets.some((p) => p.id === stored)) {
    return stored;
  }
  return presets[0]?.id ?? DEFAULT_PRESETS[0].id;
}

export function saveSelectedPresetId(id: string): void {
  safeWrite(KEYS.selectedPresetId, id);
}

export function loadActiveSession(): ActiveParkingSession | null {
  return safeRead<ActiveParkingSession | null>(KEYS.activeSession, null);
}

export function saveActiveSession(session: ActiveParkingSession | null): void {
  safeWrite(KEYS.activeSession, session);
}

export function loadHistory(): ParkingHistoryItem[] {
  const stored = safeRead<ParkingHistoryItem[]>(KEYS.history, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveHistory(history: ParkingHistoryItem[]): void {
  safeWrite(KEYS.history, history);
}

export type ThemeMode = "light" | "dark";

export function loadTheme(): ThemeMode {
  const stored = safeRead<ThemeMode | null>(KEYS.theme, null);
  if (stored === "light" || stored === "dark") return stored;
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

export function saveTheme(theme: ThemeMode): void {
  safeWrite(KEYS.theme, theme);
}

export function loadSoundAlert(): boolean {
  return safeRead<boolean>(KEYS.soundAlert, true);
}

export function saveSoundAlert(enabled: boolean): void {
  safeWrite(KEYS.soundAlert, enabled);
}
