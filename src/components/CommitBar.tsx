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
import { formatCount } from "../lib/format";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Popover } from "./ui";

export function CommitBar() {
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
            Renamed {formatCount(lastApply.renamed)} file{lastApply.renamed === 1 ? "" : "s"}
            {lastApply.twoPhase > 0 && (
              <span style={{ color: "var(--text-3)" }}>
                {" "}· {lastApply.twoPhase} needed a two-phase rename
              </span>
            )}
            {!lastApply.clean && (
              <span style={{ color: "var(--warn)" }}> · some needed attention</span>
            )}
          </span>
          <button className="btn" onClick={dismissConfirmation}>Dismiss</button>
          <button className="btn" disabled={busy} onClick={() => undo(lastApply.journalId)}>
            <Undo2 size={13} />
            Undo
          </button>
        </>
      ) : (
        <>
          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] truncate flex items-center gap-2">
              {planning && <Loader2 size={12} className="animate-spin shrink-0" style={{ color: "var(--text-3)" }} />}
              <span>{summary.total === 0 ? "No files to rename" : summary.summaryLine}</span>
            </div>
            {broken && (
              <div className="text-[11px] mt-0.5" style={{ color: "var(--collision)" }}>
                {broken} Fix it or turn it off to apply.
              </div>
            )}
            {blocked && (
              <div className="text-[11px] mt-0.5" style={{ color: "var(--collision)" }}>
                {reasonText(summary)} Resolve them, or change what happens when a name is taken.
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
            ? "Dismiss the confirmation to apply again"
            : broken
              ? "One of the rules cannot run"
              : blocked
                ? "Resolve the rows above first"
                : undefined
        }
      >
        {busy && <Loader2 size={13} className="animate-spin" />}
        {summary.applyLabel}
      </button>
      </div>
    </div>
  );
}

function FilesystemNotice() {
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
        <b>{scan.fsName}</b> ignores letter case and rejects
        <code className="mono"> {"< > : \" / \\ | ? *"}</code>, and names are capped at{" "}
        {scan.maxPath ?? 260} characters. Add a Sanitise rule, or load the
        “Sanitise for USB/FAT32” preset.
      </span>
      <button
        className="btn btn-ghost !py-0.5 !px-1.5 text-[11px] shrink-0"
        onClick={() => set("dismissedFsNotice", true)}
      >
        Dismiss
      </button>
    </div>
  );
}

function reasonText(s: { collisions: number; invalid: number; tooLong: number; reserved: number }): string {
  const bits: string[] = [];
  if (s.collisions) bits.push(`${s.collisions} collision${s.collisions === 1 ? "" : "s"}`);
  if (s.invalid) bits.push(`${s.invalid} invalid name${s.invalid === 1 ? "" : "s"}`);
  if (s.tooLong) bits.push(`${s.tooLong} too long`);
  if (s.reserved) bits.push(`${s.reserved} reserved`);
  return `${bits.join(", ")} blocking Apply.`;
}

const PLAN_FORMATS: { format: PlanFormat; name: string; extension: string; hint: string }[] = [
  { format: "csv", name: "CSV", extension: "csv", hint: "The planned names, for a spreadsheet" },
  { format: "markdown", name: "Markdown", extension: "md", hint: "The planned names, as a table" },
];

function DryRunButton({ disabled }: { disabled: boolean }) {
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
        Dry run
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
                <span className="block">Save as {f.name}…</span>
                <span className="block text-[10.5px] leading-snug" style={{ color: "var(--text-3)" }}>
                  {f.hint}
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
      title: "Save the planned changes",
      defaultPath: await inHome(`zrename-plan.${extension}`),
      filters: [{ name, extensions: [extension] }],
    });
    if (!path) return;
    toast.success("Wrote the plan", await api.savePlan(format, path));
  } catch (e) {
    toast.error("Could not write the plan", describeError(e));
  }
}
