import { open } from "@tauri-apps/plugin-dialog";
import { ChevronDown, Clock, Command, FolderOpen, RefreshCw, Save, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, describeError } from "../lib/tauri";
import { middleEllipsis } from "../lib/format";
import { inHome } from "../lib/home";
import { keyNames, tn, useT } from "../lib/i18n";
import { presetHint, presetName as shownName } from "../lib/i18n/engine";
import { loadPreset } from "../lib/presets";
import { exportRules } from "../lib/rulesFile";
import { useRuleStore } from "../store/useRuleStore";
import { useSessionStore } from "../store/useSessionStore";
import { useSettingsStore } from "../store/useSettingsStore";
import { toast } from "../store/useToastStore";
import type { Preset } from "../types";
import { WatchToggle } from "./WatchToggle";
import { CheckIcon, Popover } from "./ui";
import { PromptDialog } from "./PromptDialog";

export function TopBar({ onPalette }: { onPalette: () => void }) {
  const t = useT();
  const { scan, summary, planning, presetName, setPresetName, load, rescan, busy, closeFolder } =
    useSessionStore();
  const rules = useRuleStore((s) => s.rules);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [open_, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const folderBtn = useRef<HTMLButtonElement>(null);
  const closeRecent = useCallback(() => setRecentOpen(false), []);
  const recent = useSettingsStore((s) => s.recentFolders);
  const presetBtn = useRef<HTMLButtonElement>(null);
  const closePresets = useCallback(() => setOpen(false), []);

  useEffect(() => {
    api.listPresets().then(setPresets).catch(() => {});
  }, []);

  useEffect(() => {
    const open = () => savePreset();
    window.addEventListener("zrename:save-preset", open);
    return () => window.removeEventListener("zrename:save-preset", open);
  });

  async function choose() {
    const picked = await open({
      multiple: true,
      directory: true,
      defaultPath: scan?.roots[0] ?? recent[0] ?? (await inHome()),
    });
    if (!picked) return;
    await load(Array.isArray(picked) ? picked : [picked]);
  }

  function applyPreset(p: Preset) {
    loadPreset(p);
    setOpen(false);
  }

  function savePreset() {
    if (rules.length === 0) {
      toast.warn(t("preset_nothing"), t("preset_nothing_hint"));
      return;
    }
    setNaming(true);
  }

  async function commitPreset(name: string) {
    setNaming(false);
    try {
      await api.savePreset({ name, rules });
      setPresetName(name);
      setPresets(await api.listPresets());
      toast.success(t("preset_saved", { name }));
    } catch (e) {
      toast.error(t("preset_save_failed"), describeError(e));
    }
  }

  const root = scan?.roots[0] ?? "";
  const count = planning ? summary.total || (scan?.total ?? 0) : summary.total;

  return (
    <div
      className="flex items-center gap-3 px-3 h-10 shrink-0"
      style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}
    >
      <div className="relative min-w-0 flex items-center">
        <button className="btn btn-ghost !py-1 !px-2 min-w-0" onClick={choose} title={root}>
          <FolderOpen size={13} className="shrink-0" />
          <span className="truncate text-[12px]">
            {root ? middleEllipsis(root, 42) : t("choose_folder")}
          </span>
        </button>

        {recent.length > 0 && (
          <button
            ref={folderBtn}
            className="btn btn-ghost !p-1 shrink-0"
            onClick={() => setRecentOpen((v) => !v)}
            title={t("top_recent_title")}
            aria-label={t("top_recent")}
          >
            <ChevronDown size={11} />
          </button>
        )}

        {scan && (
          <button
            className="btn btn-ghost !p-1 shrink-0"
            onClick={closeFolder}
            disabled={busy}
            title={t("top_close_title")}
            aria-label={t("cmd_close_folder")}
          >
            <X size={11} />
          </button>
        )}

        <Popover anchor={folderBtn} open={recentOpen} onDismiss={closeRecent} width={420} align="left">
          <div>
            <div className="px-2 py-1 label">{t("top_recent_label")}</div>
            {recent.map((p) => (
              <button
                key={p}
                className="zr-menu-item"
                onClick={() => {
                  setRecentOpen(false);
                  load([p]);
                }}
              >
                <Clock size={11} className="shrink-0" style={{ color: "var(--text-3)", marginTop: 2 }} />
                <span className="mono flex-1 min-w-0 break-all !text-[11px]" title={p}>
                  {middleEllipsis(p, 58)}
                </span>
              </button>
            ))}
          </div>
        </Popover>
      </div>

      {scan && (
        <span className="text-[11.5px] tabular-nums shrink-0" style={{ color: "var(--text-3)" }}>
          {tn("files", count)}
          {scan.folders > 0 && ` · ${tn("folders", scan.folders)}`}
        </span>
      )}

      {scan && (
        <span
          className="chip shrink-0"
          title={
            scan.caseInsensitive
              ? t("top_case_ignored", { fs: scan.fsName })
              : t("top_case_kept", { fs: scan.fsName })
          }
        >
          {scan.fsName}
          {scan.caseInsensitive && ` · ${t("top_case_chip")}`}
        </span>
      )}

      <button className="btn btn-ghost !p-1.5 shrink-0" onClick={() => rescan()} disabled={!scan || busy} title={t("top_rescan_title")}>
        <RefreshCw size={13} className={busy ? "animate-spin" : undefined} />
      </button>

      <div className="flex-1" />

      <WatchToggle />

      <button className="btn btn-ghost !py-1 !px-2 shrink-0" onClick={savePreset} title={t("top_save_title")}>
        <Save size={13} />
      </button>

      <div className="relative shrink-0">
        <button
          ref={presetBtn}
          className="btn !py-1 !px-2 text-[12px]"
          onClick={() => setOpen((v) => !v)}
        >
          <span style={{ color: "var(--text-3)" }}>{t("top_preset")}</span>
          <span className="max-w-[160px] truncate">{presetName ? shownName(presetName) : t("top_preset_none")}</span>
          <ChevronDown size={12} />
        </button>

        <Popover anchor={presetBtn} open={open_} onDismiss={closePresets} width={290}>
          <div>
            {presets.length === 0 ? (
              <div className="px-3 py-2 text-[11.5px]" style={{ color: "var(--text-3)" }}>
                {t("top_no_presets")}
              </div>
            ) : (
              presets.map((p) => (
                <button key={p.name} className="zr-menu-item" onClick={() => applyPreset(p)}>
                  <span
                    className="shrink-0"
                    style={{ width: 12, color: p.name === presetName ? "var(--accent)" : "transparent" }}
                  >
                    <CheckIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words">{shownName(p.name)}</span>
                    {presetHint(p) && (
                      <span className="block text-[10.5px] leading-snug" style={{ color: "var(--text-3)" }}>
                        {presetHint(p)}
                      </span>
                    )}
                  </span>
                </button>
              ))
            )}

            <div style={{ borderTop: "1px solid var(--border)" }} className="mt-1 pt-1">
              <button
                className="zr-menu-item"
                onClick={async () => {
                  setOpen(false);
                  const p = await open({
                    multiple: false,
                    defaultPath: await inHome(),
                    filters: [{ name: "Preset", extensions: ["toml", "json"] }],
                  });
                  if (typeof p !== "string") return;
                  try {
                    const imported = await api.importPreset(p);
                    setPresets(await api.listPresets());
                    applyPreset(imported);
                  } catch (e) {
                    toast.error(t("preset_import_failed"), describeError(e));
                  }
                }}
              >
                {t("preset_import")}
              </button>
              <button
                className="zr-menu-item"
                disabled={rules.length === 0}
                onClick={() => {
                  setOpen(false);
                  exportRules("toml");
                }}
              >
                {t("preset_export")}
              </button>
            </div>
          </div>
        </Popover>
      </div>

      <button className="btn btn-ghost !py-1 !px-2 shrink-0" onClick={onPalette} title={t("top_palette_title", { key: keyNames("Ctrl+K") })}>
        <Command size={12} />
        <span className="text-[11px]">K</span>
      </button>

      <PromptDialog
        open={naming}
        title={t("preset_dialog")}
        label={t("preset_name")}
        placeholder={t("starter_photos")}
        hint={tn("preset_dialog_hint", rules.length)}
        initial={presetName ?? t("preset_default_name")}
        onCancel={() => setNaming(false)}
        onConfirm={commitPreset}
      />
    </div>
  );
}
