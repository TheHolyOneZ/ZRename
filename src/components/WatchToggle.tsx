import { listen } from "@tauri-apps/api/event";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { t as say, tn, useT } from "../lib/i18n";
import { explain } from "../lib/i18n/engine";
import { api, describeError } from "../lib/tauri";
import { useSessionStore } from "../store/useSessionStore";
import { toast } from "../store/useToastStore";
import { useRuleStore } from "../store/useRuleStore";
import type { ApplyResult } from "../types";

export function WatchToggle() {
  const t = useT();
  const { scan, presetName, refreshHistory, rescan } = useSessionStore();
  const rules = useRuleStore((s) => s.rules);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const applied = listen<ApplyResult>("zrename://watch-applied", (e) => {
      toast.success(
        tn("watch_renamed", e.payload.renamed),
        say("watch_renamed_hint"),
      );
      refreshHistory();
      rescan(false);
    });
    const failed = listen<string>("zrename://watch-error", (e) => {
      toast.warn(say("watch_left"), explain(e.payload));
    });
    const stopped = listen<string>("zrename://watch-stopped", (e) => {
      setOn(false);
      toast.error(say("watch_failed"), explain(e.payload));
    });
    return () => {
      stopped.then((f) => f()).catch(() => {});
      applied.then((f) => f()).catch(() => {});
      failed.then((f) => f()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (on && (rules.length === 0 || !scan)) {
      api.watchStop().catch(() => {});
      setOn(false);
    }
  }, [on, rules.length, scan]);

  if (!scan) return null;

  async function toggle() {
    try {
      if (on) {
        await api.watchStop();
        setOn(false);
        toast.info(t("watch_stopped"));
      } else {
        if (rules.length === 0) {
          toast.warn(t("watch_no_rules"), t("watch_no_rules_hint"));
          return;
        }
        await api.watchStart(presetName);
        setOn(true);
        toast.info(t("watch_started"), t("watch_started_hint"));
      }
    } catch (e) {
      toast.error(t("watch_failed"), describeError(e));
    }
  }

  return (
    <button
      className="btn btn-ghost !py-1 !px-2 shrink-0"
      onClick={toggle}
      title={
        on
          ? t("watch_stop_title")
          : t("watch_start_title")
      }
      style={on ? { color: "var(--accent)", background: "var(--accent-soft)" } : undefined}
    >
      {on ? <Eye size={13} /> : <EyeOff size={13} />}
      <span className="text-[11px]">{on ? t("watching") : t("watch")}</span>
    </button>
  );
}
