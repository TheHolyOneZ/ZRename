import { LANGUAGES, languageName, systemLanguage, useT, type LanguageChoice } from "../lib/i18n";
import { useSessionStore } from "../store/useSessionStore";
import { useSettingsStore } from "../store/useSettingsStore";
import { THEMES } from "../types";
import { Modal } from "./Modal";
import { Rich, Select, TextField, Toggle } from "./ui";

export function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const s = useSettingsStore();
  const { caps, setScanOptions, scanOptions, setLongPaths, setMissingToken, setPlaceholder } = useSessionStore();
  const longPaths = s.longPaths;
  const setLongPathsSetting = s.set;

  return (
    <Modal open={open} onClose={onClose} title={t("settings")} width={480}>
      <div className="flex flex-col gap-5">
        <Section label={t("set_language")}>
          <Select
            value={s.language}
            ariaLabel={t("set_language")}
            onChange={(v) => s.setLanguage(v)}
            options={[
              { value: "auto", label: t("set_language_auto", { name: languageName(systemLanguage()) }) },
              ...LANGUAGES.map((l) => ({ value: l.id as LanguageChoice, label: l.name })),
            ]}
          />
        </Section>

        <Section label={t("set_theme")}>
          <div className="grid grid-cols-2 gap-1.5">
            {THEMES.map((theme) => (
              <button
                key={theme.id}
                className="btn justify-center"
                style={
                  s.theme === theme.id
                    ? { borderColor: "var(--accent)", background: "var(--accent-soft)" }
                    : undefined
                }
                onClick={() => s.setTheme(theme.id)}
              >
                {theme.label}
              </button>
            ))}
          </div>
        </Section>

        <Section label={t("preview")}>
          <Check
            label={t("set_comfortable")}
            hint={t("set_comfortable_hint")}
            checked={s.comfortable}
            onChange={(v) => s.set("comfortable", v)}
          />
          <Check
            label={t("set_collisions")}
            checked={s.collisionsFirst}
            onChange={(v) => s.set("collisionsFirst", v)}
          />
        </Section>

        <Section label={t("set_safety")}>
          <Check
            label={t("set_paranoid")}
            hint={t("set_paranoid_hint")}
            checked={s.paranoid}
            onChange={(v) => s.set("paranoid", v)}
          />
          <Check
            label={t("set_long_paths")}
            hint={t("set_long_paths_hint")}
            checked={longPaths}
            onChange={(v) => {
              setLongPathsSetting("longPaths", v);
              setLongPaths(v);
            }}
          />
          <Check
            label={t("set_symlinks")}
            hint={t("set_symlinks_hint")}
            checked={scanOptions.follow_symlinks}
            onChange={(v) => setScanOptions({ follow_symlinks: v })}
          />
        </Section>

        <Section label={t("set_tokens")}>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11.5px]" style={{ color: "var(--text-2)" }}>
              {t("set_missing")}
            </span>
            <Select
              value={s.missingToken}
              ariaLabel={t("set_missing")}
              onChange={(v) => {
                s.set("missingToken", v as never);
                setMissingToken(v as never);
              }}
              options={[
                { value: "placeholder", label: t("set_missing_use"), hint: t("set_missing_use_hint") },
                { value: "skip", label: t("set_missing_skip"), hint: t("set_missing_skip_hint") },
              ]}
            />
          </label>

          <label className="flex items-center gap-2">
            <span className="text-[11.5px] flex-1" style={{ color: "var(--text-2)" }}>
              {t("set_stand_in")}
            </span>
            <TextField
              mono
              width={90}
              ariaLabel={t("set_stand_in")}
              value={s.placeholder}
              onChange={(v) => {
                s.set("placeholder", v);
                setPlaceholder(v);
              }}
            />
          </label>
          <p className="text-[11px] leading-snug" style={{ color: caps?.ffprobe ? "var(--ok)" : "var(--warn)" }}>
            <Rich text={caps?.ffprobe ? t("set_ffprobe_found") : t("set_ffprobe_missing")} />
          </p>
        </Section>

        {caps && (
          <Section label={t("set_files")}>
            <Path label={t("set_presets")} value={caps.presetDir} />
            <Path label={t("set_journal")} value={caps.journalDir} />
          </Section>
        )}
      </div>
    </Modal>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="label">{label}</span>
      {children}
    </div>
  );
}

function Check({
  label, hint, checked, onChange,
}: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Toggle checked={checked} onChange={onChange} label={label} hint={hint} />;
}

function Path({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px]" style={{ color: "var(--text-2)" }}>{label}</span>
      <code className="mono text-[10.5px] break-all" style={{ color: "var(--text-3)" }}>{value}</code>
    </div>
  );
}
