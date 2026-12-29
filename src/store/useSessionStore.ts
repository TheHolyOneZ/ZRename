import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { t, tn } from "../lib/i18n";
import { api, describeError } from "../lib/tauri";
import { toast } from "./useToastStore";
import { useSettingsStore } from "./useSettingsStore";
import { useRuleStore } from "./useRuleStore";
import { usePreviewStore } from "./usePreviewStore";
import {
  defaultScanOptions, emptySummary,
  type ApplyResult, type Capabilities, type ConflictPolicy,
  type FilterProblem, type HistoryEntry, type MissingToken, type RuleSpec,
  type ScanOptions, type ScanResult, type Summary,
} from "../types";

interface SessionState {
  caps: Capabilities | null;
  scan: ScanResult | null;
  summary: Summary;
  scanOptions: ScanOptions;
  filterProblem: FilterProblem | null;
  conflict: ConflictPolicy;
  presetName: string | null;
  history: HistoryEntry[];
  busy: boolean;
  planning: boolean;
  scanning: boolean;
  scanned: number;

  lastApply: ApplyResult | null;

  init: () => Promise<void>;
  load: (paths: string[], remember?: boolean) => Promise<void>;
  replan: (rules: RuleSpec[]) => void;
  setScanOptions: (patch: Partial<ScanOptions>) => Promise<void>;
  setConflict: (policy: ConflictPolicy) => Promise<void>;
  rescan: (announce?: boolean) => Promise<void>;
  closeFolder: () => Promise<void>;
  clearHistory: () => Promise<void>;
  apply: () => Promise<void>;
  undo: (id: string | null, force?: boolean) => Promise<void>;
  refreshHistory: () => Promise<void>;
  setRowExcluded: (index: number, excluded: boolean) => Promise<void>;
  excludeRows: (indices: number[], excluded: boolean) => Promise<void>;
  clearExclusions: () => Promise<void>;
  setLongPaths: (enabled: boolean) => Promise<void>;
  setMissingToken: (policy: MissingToken) => Promise<void>;
  setPlaceholder: (placeholder: string) => Promise<void>;
  setPresetName: (name: string | null) => void;
  dismissConfirmation: () => void;
}

let planTimer: ReturnType<typeof setTimeout> | null = null;
let planSeq = 0;
let filterSeq = 0;
let confirmTimer: ReturnType<typeof setTimeout> | null = null;

async function withoutBrokenFilters(options: ScanOptions): Promise<ScanOptions> {
  let usable = options;
  for (let tries = 0; tries < 3; tries++) {
    const problem = await api.checkFilter(usable);
    if (!problem) break;
    usable = { ...usable, [problem.field]: problem.field === "name_regex" ? null : [] };
  }
  return usable;
}

function followRoots(roots: string[]) {
  const { scan } = useSessionStore.getState();
  if (!scan || roots.length !== scan.roots.length) return;
  const now = new Map(scan.roots.map((old, i) => [old, roots[i]]));
  if (scan.roots.every((old) => now.get(old) === old)) return;
  const renamed = (list: string[]) => [...new Set(list.map((p) => now.get(p) ?? p))];
  const settings = useSettingsStore.getState();
  settings.set("lastRoots", renamed(settings.lastRoots));
  settings.set("recentFolders", renamed(settings.recentFolders));
  useSessionStore.setState({ scan: { ...scan, roots } });
}

export const useSessionStore = create<SessionState>((set, get) => ({
  caps: null,
  scan: null,
  summary: emptySummary(),
  scanOptions: defaultScanOptions(),
  filterProblem: null,
  conflict: "stop",
  presetName: null,
  history: [],
  busy: false,
  planning: false,
  scanning: false,
  scanned: 0,
  lastApply: null,

  init: async () => {
    listen<number>("zrename://scan-progress", (e) => {
      if (get().scanning) set({ scanned: e.payload });
    }).catch(() => {});
    try {
      set({ caps: await api.capabilities() });
      await get().refreshHistory();
      const settings = useSettingsStore.getState();
      await api.setPlaceholder(settings.placeholder);
      await api.setMissingToken(settings.missingToken);
      await api.setLongPaths(settings.longPaths);
      const args = await api.startupArgs();
      if (args.preset) {
        const match = (await api.listPresets()).find(
          (p) => p.name.toLowerCase() === args.preset!.toLowerCase(),
        );
        if (match) {
          useRuleStore.getState().setRules(
            match.rules.map((r) => ({ ...r, id: r.id || crypto.randomUUID() })),
          );
          set({ presetName: match.name });
          if (match.scan) set({ scanOptions: match.scan });
          if (match.conflict) await get().setConflict(match.conflict);
        } else {
          toast.warn(t("preset_missing", { name: args.preset }));
        }
      }
      if (args.paths.length > 0) {
        await get().load(args.paths);
        return;
      }

      if (settings.lastScanOptions) {
        set({ scanOptions: await withoutBrokenFilters({ ...defaultScanOptions(), ...settings.lastScanOptions }) });
      }
      if (settings.lastPreset && !get().presetName) set({ presetName: settings.lastPreset });
      if (settings.lastRoots.length > 0) await get().load(settings.lastRoots, false);
    } catch (e) {
      toast.error(t("say_startup_failed"), describeError(e));
    }
  },

  load: async (paths, remember = true) => {
    if (paths.length === 0) return;
    set({ busy: true, scanning: true, scanned: 0 });
    try {
      const { scanOptions, filterProblem } = get();
      const options = filterProblem ? await withoutBrokenFilters(scanOptions) : scanOptions;
      const scan = await api.scanPaths(paths, options);
      usePreviewStore.getState().reset();
      set({ scan });

      if (remember) {
        const s = useSettingsStore.getState();
        s.set("lastRoots", paths);
        s.set(
          "recentFolders",
          [...paths, ...s.recentFolders.filter((p) => !paths.includes(p))].slice(0, 8),
        );
      }
      if (scan.total === 0) {
        toast.warn(t("say_nothing_matched"), t("say_nothing_matched_hint"));
      }
      get().replan(useRuleStore.getState().rules);
    } catch (e) {
      toast.error(t("say_read_failed"), describeError(e));
    } finally {
      set({ busy: false, scanning: false });
    }
  },

  replan: (rules) => {
    if (planTimer) clearTimeout(planTimer);
    set({ planning: true });
    const seq = ++planSeq;

    planTimer = setTimeout(async () => {
      try {
        const summary = await api.setRules(rules);
        if (seq !== planSeq) return;
        set({ summary, planning: false });
      } catch (e) {
        if (seq !== planSeq) return;
        set({ planning: false });
        toast.error(t("say_rule_failed"), describeError(e));
      }
    }, 110);
  },

  setScanOptions: async (patch) => {
    const scanOptions = { ...get().scanOptions, ...patch };
    set({ scanOptions });
    const seq = ++filterSeq;
    try {
      const filterProblem = await api.checkFilter(scanOptions);
      if (seq !== filterSeq) return;
      set({ filterProblem });
      if (filterProblem) return;
      useSettingsStore.getState().set("lastScanOptions", scanOptions);
      if (!get().scan) return;
      set({ scanning: true, scanned: 0 });
      const summary = await api.setScanOptions(scanOptions);
      set({ summary });
    } catch (e) {
      toast.error(t("say_filters_failed"), describeError(e));
    } finally {
      set({ scanning: false });
    }
  },

  setConflict: async (conflict) => {
    set({ conflict });
    try {
      set({ summary: await api.setConflictPolicy(conflict) });
    } catch (e) {
      toast.error(t("say_conflict_failed"), describeError(e));
    }
  },

  rescan: async (announce = true) => {
    if (!get().scan) return;
    set({ busy: true, scanning: true, scanned: 0 });
    try {
      const summary = await api.rescan();
      usePreviewStore.getState().reset();
      set({ summary });
      if (announce) toast.info(t("say_reread"));
    } catch (e) {
      toast.error(t("say_reread_failed"), describeError(e));
    } finally {
      set({ busy: false, scanning: false });
    }
  },

  closeFolder: async () => {
    if (confirmTimer) clearTimeout(confirmTimer);
    try {
      await api.closeFolder();
    } catch (e) {
      toast.error(t("say_close_failed"), describeError(e));
      return;
    }
    usePreviewStore.getState().reset();
    useSettingsStore.getState().set("lastRoots", []);
    set({ scan: null, summary: emptySummary(), lastApply: null });
  },

  clearHistory: async () => {
    try {
      const removed = await api.clearHistory();
      await get().refreshHistory();
      toast.success(tn("history_cleared", removed));
    } catch (e) {
      toast.error(t("say_history_failed"), describeError(e));
    }
  },

  apply: async () => {
    const { summary, presetName } = get();
    if (!summary.canApply) return;
    set({ busy: true });
    try {
      const result = await api.apply(presetName, useSettingsStore.getState().paranoid);
      set({ lastApply: result });
      followRoots(result.roots);

      if (result.clean) {
        toast.success(tn("bar_renamed", result.renamed));
      } else {
        toast.warn(
          tn("say_renamed_problems", result.renamed),
          [
            result.failed.length ? tn("say_failed", result.failed.length) : "",
            result.stranded.length ? tn("say_stranded", result.stranded.length) : "",
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }

      if (confirmTimer) clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => set({ lastApply: null }), 30_000);

      await get().rescan(false);
      await get().refreshHistory();
    } catch (e) {
      toast.error(t("say_nothing_renamed"), describeError(e));
    } finally {
      set({ busy: false });
    }
  },

  undo: async (id, force = false) => {
    set({ busy: true });
    try {
      const r = await api.undoBatch(id, force);
      followRoots(r.roots);
      if (r.clean) {
        toast.success(tn("say_put_back", r.reverted));
      } else {
        toast.warn(
          t("say_reverted", { n: r.reverted, total: r.total }),
          r.skipped.length ? tn("say_changed_since", r.skipped.length) : undefined,
        );
      }
      set({ lastApply: null });
      await get().rescan(false);
      await get().refreshHistory();
    } catch (e) {
      toast.error(t("say_undo_failed"), describeError(e));
    } finally {
      set({ busy: false });
    }
  },

  refreshHistory: async () => {
    try {
      set({ history: await api.listHistory() });
    } catch {
    }
  },

  setRowExcluded: async (index, excluded) => {
    try {
      set({ summary: await api.setRowExcluded(index, excluded) });
    } catch (e) {
      toast.error(t("say_row_failed"), describeError(e));
    }
  },

  excludeRows: async (indices, excluded) => {
    try {
      set({ summary: await api.excludeRows(indices, excluded) });
    } catch (e) {
      toast.error(t("say_rows_failed"), describeError(e));
    }
  },

  clearExclusions: async () => {
    try {
      set({ summary: await api.clearExclusions() });
    } catch (e) {
      toast.error(t("say_restore_failed"), describeError(e));
    }
  },

  setLongPaths: async (enabled) => {
    try {
      set({ summary: await api.setLongPaths(enabled) });
    } catch (e) {
      toast.error(t("say_path_limit_failed"), describeError(e));
    }
  },

  setMissingToken: async (policy) => {
    try {
      set({ summary: await api.setMissingToken(policy) });
    } catch (e) {
      toast.error(t("say_change_failed"), describeError(e));
    }
  },

  setPlaceholder: async (placeholder) => {
    try {
      set({ summary: await api.setPlaceholder(placeholder) });
    } catch (e) {
      toast.error(t("say_stand_in_failed"), describeError(e));
    }
  },

  setPresetName: (presetName) => {
    useSettingsStore.getState().set("lastPreset", presetName);
    set({ presetName });
  },

  dismissConfirmation: () => {
    if (confirmTimer) clearTimeout(confirmTimer);
    set({ lastApply: null });
  },
}));
