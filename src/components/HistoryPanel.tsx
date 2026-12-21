import { ChevronDown, ChevronRight, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { formatBatchTime } from "../lib/format";
import { tn, useT } from "../lib/i18n";
import { presetName } from "../lib/i18n/engine";
import { useSessionStore } from "../store/useSessionStore";

export function HistoryPanel() {
  const t = useT();
  const { history, undo, busy, clearHistory } = useSessionStore();
  const [open, setOpen] = useState(true);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="shrink-0 flex flex-col min-h-0" style={{ borderTop: "1px solid var(--border)" }}>
      <div className="flex items-center pr-2 shrink-0">
        <button className="flex-1 flex items-center gap-1 px-3 py-2" onClick={() => setOpen((v) => !v)}>
          {open ? <ChevronDown size={12} style={{ color: "var(--text-3)" }} /> : <ChevronRight size={12} style={{ color: "var(--text-3)" }} />}
          <span className="label">{t("history")}</span>
          {history.length > 0 && (
            <span className="text-[10px] tabular-nums" style={{ color: "var(--text-3)" }}>
              {history.length}
            </span>
          )}
        </button>
        {history.length > 0 && !confirming && (
          <button
            className="btn btn-ghost !py-0.5 !px-1.5 text-[11px]"
            disabled={busy}
            onClick={() => {
              setOpen(true);
              setConfirming(true);
            }}
            title={t("history_clear_title")}
          >
            <Trash2 size={11} />
            {t("history_clear")}
          </button>
        )}
      </div>

      {confirming && (
        <div
          className="mx-2 mb-2 px-2 py-1.5 rounded flex flex-col gap-1.5 text-[11px] leading-snug"
          style={{ background: "var(--accent-soft)" }}
        >
          <span>{tn("history_confirm", history.length)}</span>
          <div className="flex justify-end gap-1.5">
            <button className="btn !py-0.5 !px-2 text-[11px]" onClick={() => setConfirming(false)}>
              {t("cancel")}
            </button>
            <button
              className="btn btn-accent !py-0.5 !px-2 text-[11px]"
              disabled={busy}
              onClick={async () => {
                setConfirming(false);
                await clearHistory();
              }}
            >
              {t("history_clear_button")}
            </button>
          </div>
        </div>
      )}

      {open && (
        <div className="px-2 pb-2 overflow-y-auto max-h-[180px]">
          {history.length === 0 ? (
            <p className="px-1 py-1 text-[11px] leading-snug" style={{ color: "var(--text-3)" }}>
              {t("history_empty")}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="group flex items-center gap-2 px-1.5 py-1 rounded transition-colors"
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--row-hover)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "")}
                  title={`${h.created}\n${h.roots.join("\n")}`}
                >
                  <span className="text-[11px] tabular-nums shrink-0" style={{ color: "var(--text-2)" }}>
                    {formatBatchTime(h.id)}
                  </span>
                  <span className="text-[11px] truncate flex-1" style={{ color: "var(--text-3)" }}>
                    {tn("files", h.count)}
                    {h.preset ? ` · ${presetName(h.preset)}` : ""}
                  </span>
                  <button
                    className="btn btn-ghost !p-1 opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0"
                    disabled={busy}
                    onClick={() => undo(h.id)}
                    title={t("history_undo_title")}
                    aria-label={t("history_undo_aria", { time: formatBatchTime(h.id) })}
                  >
                    <Undo2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
