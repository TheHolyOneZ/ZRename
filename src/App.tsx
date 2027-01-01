import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useMemo, useState } from "react";
import { api } from "./lib/tauri";
import { LANGUAGES, t as say, tn, useT } from "./lib/i18n";
import { presetHint, presetName } from "./lib/i18n/engine";
import { loadPreset } from "./lib/presets";
import { exportRules, importRules } from "./lib/rulesFile";
import { applyLabel, summaryLine } from "./lib/summary";
import type { Preset } from "./types";
import { About } from "./components/About";
import { CommandPalette, type Command } from "./components/CommandPalette";
import { CommitBar } from "./components/CommitBar";
import { DropZone } from "./components/DropZone";
import { Duplicates } from "./components/Duplicates";
import { FilterPanel } from "./components/FilterPanel";
import { HistoryPanel } from "./components/HistoryPanel";
import { ImportRules } from "./components/ImportRules";
import { PreviewTable } from "./components/PreviewTable";
import { ResizeHandles } from "./components/ResizeHandles";
import { RuleEditor } from "./components/RuleEditor";
import { RuleStack } from "./components/RuleStack";
import { ScanProgress } from "./components/ScanProgress";
import { Settings } from "./components/Settings";
import { Titlebar } from "./components/Titlebar";
import { Toasts } from "./components/Toast";
import { TopBar } from "./components/TopBar";
import { RULE_ORDER, matchesRule, ruleLabel } from "./lib/rules";
import { middleEllipsis } from "./lib/format";
import { useRuleStore } from "./store/useRuleStore";
import { useSessionStore } from "./store/useSessionStore";
import { useSettingsStore } from "./store/useSettingsStore";
import { THEMES } from "./types";

export default function App() {
  useT();
  const session = useSessionStore();
  const rules = useRuleStore((s) => s.rules);
  const selectedId = useRuleStore((s) => s.selectedId);
  const query = useRuleStore((s) => s.query);
  const settings = useSettingsStore();

  const [palette, setPalette] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [about, setAbout] = useState(false);
  const [dupes, setDupes] = useState(false);

  const selected = rules.find((r) => r.id === selectedId) ?? null;
  const shownId = selected && matchesRule(selected, query) ? selected.id : null;

  useEffect(() => {
    session.init();
  }, []);

  useEffect(() => {
    if (session.scan) session.replan(rules);
  }, [rules, session.scan]);

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === "drop" && e.payload.paths.length > 0) {
        session.load(e.payload.paths);
      }
    });
    return () => {
      unlisten.then((f) => f()).catch(() => {});
    };
  }, []);

  const [presets, setPresets] = useState<Preset[]>([]);
  useEffect(() => {
    api.listPresets().then(setPresets).catch(() => {});
  }, []);

  const commands = useCommands(setSettingsOpen, setAbout, setDupes, presets);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable === true;

      const onControl = target?.closest("button, [role='listbox']") != null;

      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
        return;
      }
      if (ctrl && e.key === "Enter") {
        e.preventDefault();
        session.apply();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        session.undo(null);
        return;
      }
      if (ctrl && e.key.toLowerCase() === "f") {
        e.preventDefault();
        document.getElementById("preview-filter")?.focus();
        return;
      }
      if (e.key === "F5") {
        e.preventDefault();
        session.rescan();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "s") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("zrename:save-preset"));
        return;
      }
      if (ctrl && e.key.toLowerCase() === "n") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("zrename:add-rule"));
        return;
      }
      if (typing) return;

      if (ctrl && e.key.toLowerCase() === "d" && shownId) {
        e.preventDefault();
        useRuleStore.getState().duplicate(shownId);
        return;
      }
      if (e.key === "F2" && shownId) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("zrename:rename-rule", { detail: shownId }));
        return;
      }
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && shownId) {
        e.preventDefault();
        useRuleStore.getState().nudge(shownId, e.key === "ArrowUp" ? -1 : 1);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && shownId && !onControl) {
        e.preventDefault();
        useRuleStore.getState().remove(shownId);
        return;
      }
      if (e.key === " " && shownId && !onControl) {
        e.preventDefault();
        useRuleStore.getState().toggle(shownId);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shownId]);

  const subtitle = session.scan ? middleEllipsis(session.scan.roots[0] ?? "", 52) : undefined;

  return (
    <div className="h-full flex flex-col" style={{ background: "var(--bg)" }}>
      <ResizeHandles />
      <Titlebar onAbout={() => setAbout(true)} onSettings={() => setSettingsOpen(true)} subtitle={subtitle} />
      <TopBar onPalette={() => setPalette(true)} />

      <div className="flex-1 flex flex-col min-h-0 relative">
      {!session.scan ? (
        <DropZone />
      ) : (
        <div className="flex-1 flex min-h-0">
          <aside
            className="w-[300px] shrink-0 flex flex-col min-h-0 overflow-y-auto"
            style={{ background: "var(--surface-2)", borderRight: "1px solid var(--border)" }}
          >
            <RuleStack />
            <div className="flex-1" />
            <FilterPanel />
            <HistoryPanel />
          </aside>

          <main className="flex-1 flex flex-col min-w-0">
            <PreviewTable />

            {selected && (
              <div
                className="shrink-0 max-h-[42%] overflow-y-auto"
                style={{ borderTop: "1px solid var(--border)", background: "var(--surface-2)" }}
              >
                <RuleEditor rule={selected} />
              </div>
            )}

            <CommitBar />
          </main>
        </div>
      )}
      <ScanProgress />
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} />
      <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <About open={about} onClose={() => setAbout(false)} />
      <Duplicates open={dupes} onClose={() => setDupes(false)} />
      <ImportRules />
      <Toasts />


      <span hidden>{settings.theme}</span>
    </div>
  );
}

function useCommands(
  openSettings: (v: boolean) => void,
  openAbout: (v: boolean) => void,
  openDupes: (v: boolean) => void,
  presets: Preset[],
): Command[] {
  const session = useSessionStore();
  const settings = useSettingsStore();
  const hasRules = useRuleStore((s) => s.rules.length > 0);

  return useMemo(() => {
    const list: Command[] = [
      {
        id: "apply",
        label: applyLabel(session.summary),
        hint: summaryLine(session.summary),
        shortcut: "Ctrl+Enter",
        run: () => session.apply(),
        disabled: !session.summary.canApply,
      },
      {
        id: "undo",
        label: say("cmd_undo"),
        hint: session.history[0] ? tn("files", session.history[0].count) : undefined,
        shortcut: "Ctrl+Z",
        run: () => session.undo(null),
        disabled: session.history.length === 0,
      },
      { id: "rescan", label: say("cmd_rescan"), shortcut: "F5", run: () => session.rescan() },
      {
        id: "close-folder",
        label: say("cmd_close_folder"),
        hint: say("cmd_close_folder_hint"),
        run: () => session.closeFolder(),
        disabled: !session.scan,
      },
      {
        id: "hide-unchanged",
        label: say(settings.hideUnchanged ? "cmd_show_unchanged" : "cmd_hide_unchanged"),
        run: () => settings.set("hideUnchanged", !settings.hideUnchanged),
      },
      {
        id: "density",
        label: say(settings.comfortable ? "cmd_compact" : "cmd_comfortable"),
        run: () => settings.set("comfortable", !settings.comfortable),
      },
      {
        id: "dupes",
        label: say("cmd_dupes"),
        hint: say("cmd_dupes_hint"),
        run: () => openDupes(true),
        disabled: !session.scan,
      },
      { id: "settings", label: say("settings"), run: () => openSettings(true) },
      { id: "about", label: say("about_title"), run: () => openAbout(true) },
    ];

    list.push(
      { id: "import-rules", label: say("rules_import"), hint: say("rules_import_hint"), run: importRules },
      { id: "export-toml", label: say("rules_export_toml"), run: () => exportRules("toml"), disabled: !hasRules },
      { id: "export-json", label: say("rules_export_json"), run: () => exportRules("json"), disabled: !hasRules },
    );

    for (const p of presets) {
      list.push({
        id: `preset-${p.name}`,
        label: say("cmd_preset", { name: presetName(p.name) }),
        hint: presetHint(p) ?? tn("rules", p.rules.length),
        run: () => loadPreset(p),
      });
    }

    for (const kind of RULE_ORDER) {
      list.push({
        id: `add-${kind}`,
        label: say("cmd_add_rule", { name: ruleLabel(kind) }),
        run: () => useRuleStore.getState().add(kind),
      });
    }

    for (const theme of THEMES) {
      list.push({
        id: `theme-${theme.id}`,
        label: say("cmd_theme", { name: theme.label }),
        run: () => settings.setTheme(theme.id),
        disabled: settings.theme === theme.id,
      });
    }

    for (const l of LANGUAGES) {
      list.push({
        id: `language-${l.id}`,
        label: say("cmd_language", { name: l.name }),
        run: () => settings.setLanguage(l.id),
        disabled: settings.language === l.id,
      });
    }

    return list;
  }, [session, settings, openSettings, openAbout, openDupes, presets, hasRules]);
}
