import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { dateText, parseDate, parseList, parseSize, sizeText } from "../lib/format";
import { useT } from "../lib/i18n";
import { explain } from "../lib/i18n/engine";
import { useSessionStore } from "../store/useSessionStore";
import type { FilterProblem } from "../types";
import { Checkbox, Select, TextField } from "./ui";

export function FilterPanel() {
  const t = useT();
  const { scanOptions, setScanOptions, filterProblem, conflict, setConflict } = useSessionStore();
  const [open, setOpen] = useState(true);
  const [wantMore, setMore] = useState(
    () =>
      scanOptions.include_globs.length > 0 ||
      [
        scanOptions.name_regex, scanOptions.min_size, scanOptions.max_size,
        scanOptions.modified_after, scanOptions.modified_before,
      ].some((v) => v !== null),
  );
  const wrong = (field: FilterProblem["field"]) =>
    filterProblem?.field === field ? explain(filterProblem.message) : undefined;
  const more = wantMore || !!wrong("include_globs") || !!wrong("name_regex");

  const [minText, setMinText] = useDraft(scanOptions.min_size, parseSize, sizeText);
  const [maxText, setMaxText] = useDraft(scanOptions.max_size, parseSize, sizeText);
  const [afterText, setAfterText] = useDraft(scanOptions.modified_after, parseDate, dateText);
  const [beforeText, setBeforeText] = useDraft(scanOptions.modified_before, endOfDay, dateText);

  const minSize = parseSize(minText);
  const maxSize = parseSize(maxText);
  const after = parseDate(afterText);
  const before = endOfDay(beforeText);

  const active =
    scanOptions.extensions.length +
    scanOptions.exclude_globs.length +
    scanOptions.include_globs.length +
    (scanOptions.name_regex ? 1 : 0) +
    (scanOptions.min_size !== null ? 1 : 0) +
    (scanOptions.max_size !== null ? 1 : 0) +
    (scanOptions.modified_after !== null ? 1 : 0) +
    (scanOptions.modified_before !== null ? 1 : 0);

  return (
    <div className="shrink-0" style={{ borderTop: "1px solid var(--border)" }}>
      <button className="w-full flex items-center gap-1 px-3 py-2" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={12} style={{ color: "var(--text-3)" }} /> : <ChevronRight size={12} style={{ color: "var(--text-3)" }} />}
        <span className="label">{t("filters")}</span>
        {active > 0 && (
          <span className="chip !py-0" style={{ color: "var(--accent)", borderColor: "var(--accent)" }}>
            {active}
          </span>
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2">
          <Field label={t("filter_extensions")}>
            <ListField
              placeholder="jpg, png, pdf"
              value={scanOptions.extensions}
              onChange={(extensions) => setScanOptions({ extensions })}
            />
          </Field>

          <Field label={t("filter_exclude")} problem={wrong("exclude_globs")}>
            <ListField
              placeholder="*.tmp, .git/*"
              value={scanOptions.exclude_globs}
              invalid={!!wrong("exclude_globs")}
              onChange={(exclude_globs) => setScanOptions({ exclude_globs })}
            />
          </Field>

          <Check
            label={t("filter_subfolders")}
            checked={scanOptions.recursive}
            onChange={(v) => setScanOptions({ recursive: v, max_depth: v ? scanOptions.max_depth : null })}
          />

          {scanOptions.recursive && (
            <Field label={t("filter_depth")}>
              <TextField
                type="number"
                min={0}
                width={80}
                placeholder={t("filter_depth_all")}
                value={scanOptions.max_depth ?? ""}
                onChange={(v) => setScanOptions({ max_depth: v === "" ? null : Number(v) })}
              />
            </Field>
          )}

          <Check label={t("filter_folders")} checked={scanOptions.include_dirs} onChange={(v) => setScanOptions({ include_dirs: v })} />
          <Check label={t("filter_root")} checked={scanOptions.include_root} onChange={(v) => setScanOptions({ include_root: v })} />
          <Check label={t("filter_hidden")} checked={scanOptions.include_hidden} onChange={(v) => setScanOptions({ include_hidden: v })} />

          <button
            className="flex items-center gap-1 text-[11px] mt-0.5 self-start"
            style={{ color: "var(--text-3)" }}
            onClick={() => setMore(!more)}
          >
            {more ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            {more ? t("filter_fewer") : t("filter_more")}
          </button>

          {more && (
            <div className="flex flex-col gap-2 pl-1" style={{ borderLeft: "1px solid var(--border)" }}>
              <div className="pl-2 flex flex-col gap-2">
                <Field label={t("filter_only")} problem={wrong("include_globs")}>
                  <ListField
                    placeholder="IMG_*, DSC_*"
                    value={scanOptions.include_globs}
                    invalid={!!wrong("include_globs")}
                    onChange={(include_globs) => setScanOptions({ include_globs })}
                  />
                </Field>

                <Field label={t("filter_name")} problem={wrong("name_regex")}>
                  <TextField
                    mono
                    invalid={!!wrong("name_regex")}
                    placeholder={"^S\\d{2}E\\d{2}"}
                    value={scanOptions.name_regex ?? ""}
                    onChange={(v) => setScanOptions({ name_regex: v === "" ? null : v })}
                  />
                </Field>

                <div className="flex gap-2">
                  <Field label={t("filter_larger")}>
                    <TextField
                      mono
                      placeholder="1MB"
                      invalid={minSize === undefined}
                      value={minText}
                      onChange={(v) => {
                        setMinText(v);
                        const n = parseSize(v);
                        if (n !== undefined) setScanOptions({ min_size: n });
                      }}
                    />
                  </Field>
                  <Field label={t("filter_smaller")}>
                    <TextField
                      mono
                      placeholder="500MB"
                      invalid={maxSize === undefined}
                      value={maxText}
                      onChange={(v) => {
                        setMaxText(v);
                        const n = parseSize(v);
                        if (n !== undefined) setScanOptions({ max_size: n });
                      }}
                    />
                  </Field>
                </div>

                <div className="flex gap-2">
                  <Field label={t("filter_after")}>
                    <TextField
                      type="date"
                      invalid={after === undefined}
                      value={afterText}
                      onChange={(v) => {
                        setAfterText(v);
                        const n = parseDate(v);
                        if (n !== undefined) setScanOptions({ modified_after: n });
                      }}
                    />
                  </Field>
                  <Field label={t("filter_before")}>
                    <TextField
                      type="date"
                      invalid={before === undefined}
                      value={beforeText}
                      onChange={(v) => {
                        setBeforeText(v);
                        const n = endOfDay(v);
                        if (n !== undefined) setScanOptions({ modified_before: n });
                      }}
                    />
                  </Field>
                </div>
              </div>
            </div>
          )}

          <Field label={t("taken_label")}>
            <Select
              value={conflict}
              onChange={(v) => setConflict(v as never)}
              ariaLabel={t("taken_aria")}
              options={[
                { value: "stop", label: t("taken_stop"), hint: t("taken_stop_hint") },
                { value: "skip", label: t("taken_skip"), hint: t("taken_skip_hint") },
                { value: "suffix", label: t("taken_suffix"), hint: t("taken_suffix_hint") },
                { value: "overwrite", label: t("taken_overwrite"), hint: t("taken_overwrite_hint") },
              ]}
            />
          </Field>

          {conflict === "overwrite" && (
            <p className="text-[10.5px] leading-snug" style={{ color: "var(--collision)" }}>
              {t("taken_overwrite_warning")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const endOfDay = (text: string) => parseDate(text, true);

function useDraft<T>(
  value: T,
  parse: (text: string) => T | undefined,
  show: (value: T) => string,
): [string, (text: string) => void] {
  const shown = show(value);
  const [text, setText] = useState(shown);

  useEffect(() => {
    const typed = parse(text);
    if (typed === undefined || show(typed) !== shown) setText(shown);
  }, [shown]);

  return [text, setText];
}

function ListField({
  value, onChange, placeholder, invalid,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  invalid?: boolean;
}) {
  const [text, setText] = useDraft(value, parseList, (v) => v.join(", "));
  return (
    <TextField
      mono
      placeholder={placeholder}
      invalid={invalid}
      value={text}
      onChange={(v) => {
        setText(v);
        const next = parseList(v);
        if (next.join() !== value.join()) onChange(next);
      }}
    />
  );
}

function Field({
  label, problem, children,
}: { label: string; problem?: string; children: React.ReactNode }) {
  const t = useT();
  return (
    <label className="flex flex-col gap-1 min-w-0 flex-1">
      <span className="text-[10.5px]" style={{ color: "var(--text-3)" }}>{label}</span>
      {children}
      {problem && (
        <span className="text-[10.5px] leading-snug" style={{ color: "var(--collision)" }}>
          {t("filter_problem", { why: problem })}
        </span>
      )}
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Checkbox checked={checked} onChange={onChange} label={label} />;
}
