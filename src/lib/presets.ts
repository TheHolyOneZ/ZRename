import { useRuleStore } from "../store/useRuleStore";
import { useSessionStore } from "../store/useSessionStore";
import { toast } from "../store/useToastStore";
import type { Preset } from "../types";
import { t, tn } from "./i18n";
import { presetName } from "./i18n/engine";

export function loadPreset(preset: Preset) {
  const session = useSessionStore.getState();
  useRuleStore.getState().setRules(
    preset.rules.map((r) => ({ ...r, id: r.id || crypto.randomUUID() })),
  );
  session.setPresetName(preset.name);
  if (preset.scan) session.setScanOptions(preset.scan);
  if (preset.conflict) session.setConflict(preset.conflict);
  toast.info(t("preset_loaded", { name: presetName(preset.name) }), tn("rules", preset.rules.length));
}
