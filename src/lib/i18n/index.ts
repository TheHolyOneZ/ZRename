import { create } from "zustand";
import { de } from "./de";
import { en, type Key, type Messages } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { pt } from "./pt";
import { zh } from "./zh";

export type { Key, Messages } from "./en";

export type Language = "en" | "de" | "zh-CN" | "es" | "fr" | "pt-BR";
export type LanguageChoice = Language | "auto";

export const LANGUAGES: { id: Language; name: string; messages: Messages }[] = [
  { id: "en", name: "English", messages: en },
  { id: "de", name: "Deutsch", messages: de },
  { id: "es", name: "Español", messages: es },
  { id: "fr", name: "Français", messages: fr },
  { id: "pt-BR", name: "Português (Brasil)", messages: pt },
  { id: "zh-CN", name: "简体中文", messages: zh },
];

type CountKey<K = Key> = K extends `${infer Base}_other` ? Base : never;
export type Params = Record<string, string | number>;

const useLanguageStore = create<{ language: Language }>(() => ({ language: "en" }));

const base = (tag: string) => tag.toLowerCase().split(/[-_]/)[0];

export function matchLanguage(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const found = LANGUAGES.find((l) => base(l.id) === base(tag));
    if (found) return found.id;
  }
  return "en";
}

export function systemLanguage(): Language {
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language ?? "en"];
  return matchLanguage(tags);
}

export function languageName(id: Language): string {
  return LANGUAGES.find((l) => l.id === id)?.name ?? id;
}

export function applyLanguage(choice: LanguageChoice) {
  const known = LANGUAGES.some((l) => l.id === choice);
  const language = known ? (choice as Language) : systemLanguage();
  document.documentElement.lang = language;
  useLanguageStore.setState({ language });
}

export function currentLanguage(): Language {
  return useLanguageStore.getState().language;
}

export function locale(): string {
  const language = currentLanguage();
  return language === "en" ? "en-US" : language;
}

export function fill(text: string, params: Params): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

function messages(): Messages {
  const language = currentLanguage();
  return LANGUAGES.find((l) => l.id === language)?.messages ?? en;
}

export function t(key: Key, params: Params = {}): string {
  return fill(messages()[key], params);
}

export function tn(key: CountKey, n: number, params: Params = {}): string {
  const form = new Intl.PluralRules(locale()).select(n);
  const exact = `${key}_${form}`;
  const chosen = (exact in en ? exact : `${key}_other`) as Key;
  return t(chosen, { n: n.toLocaleString(locale()), ...params });
}

export function useT(): typeof t {
  useLanguageStore((s) => s.language);
  return t;
}

const KEYS: Record<string, Key> = {
  Ctrl: "key_ctrl", Alt: "key_alt", Enter: "key_enter", Delete: "key_delete", Space: "key_space",
};

export function keyNames(combo: string): string {
  return combo
    .split("+")
    .map((k) => (KEYS[k] ? t(KEYS[k]) : k))
    .join("+");
}
