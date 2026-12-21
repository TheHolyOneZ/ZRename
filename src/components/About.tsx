import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink } from "lucide-react";
import { keyNames, t as say, useT, type Key } from "../lib/i18n";
import { useSessionStore } from "../store/useSessionStore";
import { toast } from "../store/useToastStore";
import { describeError } from "../lib/tauri";
import { Modal } from "./Modal";

function visit(url: string) {
  openUrl(url).catch((e) =>
    toast.error(say("about_link_failed"), `${url}: ${describeError(e)}`),
  );
}

const LINKS: { url: string; label: string; hint: Key }[] = [
  {
    url: "https://zsync.eu/zrename/",
    label: "zsync.eu/zrename",
    hint: "about_link_home",
  },
  {
    url: "https://github.com/TheHolyOneZ/ZRename",
    label: "ZRename on GitHub",
    hint: "about_link_source",
  },
  {
    url: "https://github.com/TheHolyOneZ",
    label: "TheHolyOneZ on GitHub",
    hint: "about_link_author",
  },
  { url: "https://zsync.eu", label: "zsync.eu", hint: "about_link_more" },
  { url: "https://zlogic.eu", label: "zlogic.eu", hint: "about_link_mods" },
];

const SHORTCUTS: [string, Key][] = [
  ["Ctrl+K", "key_palette"],
  ["Ctrl+Enter", "key_apply"],
  ["Ctrl+Z", "cmd_undo"],
  ["Alt+↑ / ↓", "key_reorder"],
  ["Ctrl+D", "key_duplicate"],
  ["Ctrl+N", "key_add"],
  ["Ctrl+S", "key_save_preset"],
  ["Delete", "key_remove"],
  ["Space", "key_toggle"],
  ["F2", "key_rename"],
  ["Ctrl+F", "key_filter"],
  ["F5", "cmd_rescan"],
];

export function About({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const caps = useSessionStore((s) => s.caps);

  return (
    <Modal open={open} onClose={onClose} title={t("about_title")} width={460}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <img src="/icon.png" alt="" className="w-12 h-12" />
          <div>
            <div className="text-[14px] font-semibold">ZRename {caps?.version && `v${caps.version}`}</div>
            <div className="text-[11.5px]" style={{ color: "var(--text-3)" }}>
              {t("about_tagline")}
            </div>
          </div>
        </div>

        <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-2)" }}>
          {t("about_body")}
        </p>

        <div className="flex flex-col gap-1">
          <span className="label">{t("about_keyboard")}</span>
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {SHORTCUTS.map(([key, what]) => (
              <div key={key} className="contents">
                <kbd className="chip mono !text-[10px] justify-self-start">{keyNames(key)}</kbd>
                <span className="text-[11.5px]" style={{ color: "var(--text-2)" }}>{t(what)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
          <span className="label">{t("about_elsewhere")}</span>
          {LINKS.map((l) => (
            <button
              key={l.url}
              className="zr-menu-item !px-2"
              onClick={() => visit(l.url)}
            >
              <ExternalLink size={12} className="shrink-0" style={{ color: "var(--text-3)", marginTop: 2 }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{l.label}</span>
                <span className="block truncate text-[10.5px]" style={{ color: "var(--text-3)" }}>
                  {t(l.hint)}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="pt-3" style={{ borderTop: "1px solid var(--border)" }}>
          <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
            GPL-3.0 · TheHolyOneZ
          </span>
        </div>
      </div>
    </Modal>
  );
}
