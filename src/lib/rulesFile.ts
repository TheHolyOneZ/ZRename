import { open, save } from "@tauri-apps/plugin-dialog";
import { create } from "zustand";
import { useRuleStore } from "../store/useRuleStore";
import { useSessionStore } from "../store/useSessionStore";
import { toast } from "../store/useToastStore";
import type { RulesFile } from "../types";
import { inHome } from "./home";
import { t, tn } from "./i18n";
import { presetName } from "./i18n/engine";
import { api, describeError, type RulesFormat } from "./tauri";

export const useImportStore = create<{ waiting: RulesFile | null }>(() => ({ waiting: null }));

export function fileStem(name: string): string {
  return name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase() || "rules";
}

export async function exportRules(format: RulesFormat) {
  const { rules } = useRuleStore.getState();
  if (rules.length === 0) return;
  const preset = useSessionStore.getState().presetName;
  const name = preset ? presetName(preset) : t("rules_file_name");
  try {
    const path = await save({
      defaultPath: await inHome(`${fileStem(name)}.${format}`),
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
    if (!path) return;
    const written = await api.exportRules({ name, rules }, format, path);
    toast.success(tn("rules_exported", rules.length), written);
  } catch (e) {
    toast.error(t("rules_export_failed"), describeError(e));
  }
}

export async function importRules() {
  try {
    const path = await open({
      multiple: false,
      defaultPath: await inHome(),
      filters: [{ name: t("rules_file"), extensions: ["toml", "json"] }],
    });
    if (typeof path !== "string") return;
    const file = await api.readRules(path);
    if (useRuleStore.getState().rules.length === 0) takeRules(file, "replace");
    else useImportStore.setState({ waiting: file });
  } catch (e) {
    toast.error(t("rules_import_failed"), describeError(e));
  }
}

export function takeRules(file: RulesFile, how: "replace" | "append") {
  const store = useRuleStore.getState();
  store.setRules(how === "replace" ? file.rules : [...store.rules, ...file.rules]);
  if (how === "replace") useSessionStore.getState().setPresetName(null);
  useImportStore.setState({ waiting: null });
  toast.success(tn("rules_imported", file.rules.length));
}
