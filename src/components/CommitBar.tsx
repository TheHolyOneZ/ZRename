import { save } from "@tauri-apps/plugin-dialog";
import { CheckCircle2, ChevronDown, FileDown, Loader2, Undo2 } from "lucide-react";
import { inHome } from "../lib/home";
import { describeProblems } from "../lib/rules";
import { api, describeError, type PlanFormat } from "../lib/tauri";
import { useSessionStore } from "../store/useSessionStore";
import { useRuleStore } from "../store/useRuleStore";
import { useSettingsStore } from "../store/useSettingsStore";
import { AlertTriangle } from "lucide-react";
import { toast } from "../store/useToastStore";
import { t as say, tn, useT, type Key } from "../lib/i18n";
import { presetName } from "../lib/i18n/engine";
import { applyLabel, blockingText, summaryLine } from "../lib/summary";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Popover, Rich } from "./ui";

export function CommitBar() {
  const t = useT();
  const { summary, apply, undo, busy, planning, lastApply, dismissConfirmation } = useSessionStore();
  const rules = useRuleStore((s) => s.rules);
  const ref = useRef<HTMLDivElement>(null);
  const broken = describeProblems(rules, summary.ruleProblems);

  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    document.documentElement.style.setProperty("--toast-bottom", `${h + 12}px`);
    return () => {
      document.documentElement.style.removeProperty("--toast-bottom");
    };
  });

  const blocked = summary.blocking > 0;

  return (
    <div ref={ref} className="shrink-0">
      <FilesystemNotice />
      <div
        className="commit-bar flex items-center gap-3 px-3 py-2"
        data-confirmed={lastApply ? "true" : undefined}
      >
      {lastApply ? (
        <>
          <CheckCircle2 size={15} style={{ color: "var(--ok)" }} className="shrink-0" />
          <span className="text-[12.5px] flex-1 min-w-0 truncate">
            {tn("bar_renamed", lastApply.renamed)}
            {lastApply.twoPhase > 0 && (
              <span style={{ color: "var(--text-3)" }}>
                {" "}· {tn("bar_two_phase", lastApply.twoPhase)}
              </span>
            )}
            {!lastApply.clean && (
              <span style={{ color: "var(--warn)" }}> · {t("bar_attention")}</span>
            )}
          </span>
          <button className="btn" onClick={dismissConfirmation}>{t("dismiss")}</button>
          <button className="btn" disabled={busy} onClick={() => undo(lastApply.journalId)}>
            <Undo2 size={13} />
            {t("undo")}
          </button>
        </>
      ) : (
        <>
          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] truncate flex items-center gap-2">
              {planning && <Loader2 size={12} className="animate-spin shrink-0" style={{ color: "var(--text-3)" }} />}
              <span>{summary.total === 0 ? t("bar_no_files") : summaryLine(summary)}</span>
            </div>
            {broken && (
              <div className="text-[11px] mt-0.5" style={{ color: "var(--collision)" }}>
                {broken} {t("bar_fix")}
              </div>
            )}
            {blocked && (
              <div className="text-[11px] mt-0.5" style={{ color: "var(--collision)" }}>
                {blockingText(summary)}
              </div>
            )}
          </div>

          <DryRunButton disabled={summary.total === 0 || broken !== ""} />
        </>
      )}

      <button
        className="btn btn-accent"
        disabled={!summary.canApply || busy || !!lastApply}
        onClick={apply}
        title={
          lastApply
            ? t("bar_again_title")
            : broken
              ? t("bar_broken_title")
              : blocked
                ? t("bar_blocked_title")
                : undefined
        }
      >
        {busy && <Loader2 size={13} className="animate-spin" />}
        {applyLabel(summary)}
      </button>
      </div>
    </div>
  );
}

function FilesystemNotice() {
  const t = useT();
  const scan = useSessionStore((s) => s.scan);
  const rules = useRuleStore((s) => s.rules);
  const dismissed = useSettingsStore((s) => s.dismissedFsNotice);
  const set = useSettingsStore((s) => s.set);

  if (!scan || !scan.needsSanitising || dismissed) return null;

  const sanitising = rules.some((r) => r.enabled && r.kind === "sanitise");
  if (sanitising) return null;

  return (
    <div
      className="flex items-center gap-2 px-3 py-1.5 text-[11.5px]"
      style={{ background: "var(--accent-soft)", borderTop: "1px solid var(--border)" }}
    >
      <AlertTriangle size={12} className="shrink-0" style={{ color: "var(--warn)" }} />
      <span className="flex-1 min-w-0">
        <Rich
          text={t("bar_fs_notice", {
            fs: scan.fsName,
            chars: "< > : \" / \\ | ? *",
            max: scan.maxPath ?? 260,
            preset: presetName("Sanitise for USB/FAT32"),
          })}
        />
      </span>
      <button
        className="btn btn-ghost !py-0.5 !px-1.5 text-[11px] shrink-0"
        onClick={() => set("dismissedFsNotice", true)}
      >
        {t("dismiss")}
      </button>
    </div>
  );
}

const PLAN_FORMATS: { format: PlanFormat; name: string; extension: string; hint: Key }[] = [
  { format: "csv", name: "CSV", extension: "csv", hint: "dry_csv_hint" },
  { format: "markdown", name: "Markdown", extension: "md", hint: "dry_markdown_hint" },
];

function DryRunButton({ disabled }: { disabled: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        ref={button}
        className="btn"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
      >
        <FileDown size={13} />
        {t("dry_run")}
        <ChevronDown size={11} />
      </button>
      <Popover anchor={button} open={open && !disabled} onDismiss={close} width={220}>
        <div>
          {PLAN_FORMATS.map((f) => (
            <button
              key={f.format}
              className="zr-menu-item"
              onClick={() => {
                setOpen(false);
                savePlan(f);
              }}
            >
              <span className="min-w-0">
                <span className="block">{t("dry_save_as", { format: f.name })}</span>
                <span className="block text-[10.5px] leading-snug" style={{ color: "var(--text-3)" }}>
                  {t(f.hint)}
                </span>
              </span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}

async function savePlan({ format, name, extension }: (typeof PLAN_FORMATS)[number]) {
  try {
    const path = await save({
      title: say("dry_title"),
      defaultPath: await inHome(`zrename-plan.${extension}`),
      filters: [{ name, extensions: [extension] }],
    });
    if (!path) return;
    toast.success(say("dry_done"), await api.savePlan(format, path));
  } catch (e) {
    toast.error(say("dry_failed"), describeError(e));
  }
}
