import { create } from "zustand";
import { persist } from "zustand/middleware";
import { applyLanguage, type LanguageChoice } from "../lib/i18n";
import type { MissingToken, ScanOptions, ThemeName } from "../types";

interface SettingsState {
  theme: ThemeName;
  language: LanguageChoice;
  comfortable: boolean;
  paranoid: boolean;
  placeholder: string;
  missingToken: MissingToken;
  hideUnchanged: boolean;
  collisionsFirst: boolean;

  columnSplit: number;
  dismissedFsNotice: boolean;
  longPaths: boolean;
  recentFolders: string[];

  lastRoots: string[];
  lastScanOptions: ScanOptions | null;
  lastPreset: string | null;
  setTheme: (t: ThemeName) => void;
  setLanguage: (l: LanguageChoice) => void;
  set: <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "bench",
      language: "auto",
      comfortable: false,
      paranoid: false,
      placeholder: "_",
      missingToken: "placeholder",
      hideUnchanged: false,
      collisionsFirst: true,
      columnSplit: 0.5,
      dismissedFsNotice: false,
      longPaths: true,
      recentFolders: [],
      lastRoots: [],
      lastScanOptions: null,
      lastPreset: null,
      setTheme: (theme) => {
        document.documentElement.dataset.theme = theme;
        set({ theme });
      },
      setLanguage: (language) => {
        applyLanguage(language);
        set({ language });
      },
      set: (key, value) => set({ [key]: value } as never),
    }),
    { name: "zrename.settings" },
  ),
);

export function initLook() {
  const { theme, language } = useSettingsStore.getState();
  document.documentElement.dataset.theme = theme;
  applyLanguage(language);
}

export function rowHeight(comfortable: boolean): number {
  return comfortable ? 34 : 26;
}
