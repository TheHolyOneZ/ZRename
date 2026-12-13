import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { dateText, parseDate, parseList, parseSize, sizeText } from "../lib/format";
import { useSessionStore } from "../store/useSessionStore";
import type { FilterProblem } from "../types";
import { Checkbox, Select, TextField } from "./ui";

export function FilterPanel() {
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
    filterProblem?.field === field ? filterProblem.message : undefined;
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
        <span className="label">Filters</span>
        {active > 0 && (
          <span className="chip !py-0" style={{ color: "var(--accent)", borderColor: "var(--accent)" }}>
            {active}
          </span>
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2">
          <Field label="Extensions">
            <ListField
              placeholder="jpg, png, pdf"
              value={scanOptions.extensions}
              onChange={(extensions) => setScanOptions({ extensions })}
            />
          </Field>

          <Field label="Exclude" problem={wrong("exclude_globs")}>
            <ListField
              placeholder="*.tmp, .git/*"
              value={scanOptions.exclude_globs}
              invalid={!!wrong("exclude_globs")}
              onChange={(exclude_globs) => setScanOptions({ exclude_globs })}
            />
          </Field>

          <Check
            label="Include subfolders"
            checked={scanOptions.recursive}
            onChange={(v) => setScanOptions({ recursive: v, max_depth: v ? scanOptions.max_depth : null })}
          />

          {scanOptions.recursive && (
            <Field label="Depth limit">
              <TextField
                type="number"
                min={0}
                width={80}
                placeholder="all"
                value={scanOptions.max_depth ?? ""}
                onChange={(v) => setScanOptions({ max_depth: v === "" ? null : Number(v) })}
              />
            </Field>
          )}

          <Check label="Rename folders too" checked={scanOptions.include_dirs} onChange={(v) => setScanOptions({ include_dirs: v })} />
          <Check label="Include hidden files" checked={scanOptions.include_hidden} onChange={(v) => setScanOptions({ include_hidden: v })} />

          <button
            className="flex items-center gap-1 text-[11px] mt-0.5 self-start"
            style={{ color: "var(--text-3)" }}
            onClick={() => setMore(!more)}
          >
            {more ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            {more ? "Fewer filters" : "More filters"}
          </button>

          {more && (
            <div className="flex flex-col gap-2 pl-1" style={{ borderLeft: "1px solid var(--border)" }}>
              <div className="pl-2 flex flex-col gap-2">
                <Field label="Only these (glob)" problem={wrong("include_globs")}>
                  <ListField
                    placeholder="IMG_*, DSC_*"
                    value={scanOptions.include_globs}
                    invalid={!!wrong("include_globs")}
                    onChange={(include_globs) => setScanOptions({ include_globs })}
                  />
                </Field>

                <Field label="Name matches (regex)" problem={wrong("name_regex")}>
                  <TextField
                    mono
                    invalid={!!wrong("name_regex")}
                    placeholder={"^S\\d{2}E\\d{2}"}
                    value={scanOptions.name_regex ?? ""}
                    onChange={(v) => setScanOptions({ name_regex: v === "" ? null : v })}
                  />
                </Field>

                <div className="flex gap-2">
                  <Field label="Larger than">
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
                  <Field label="Smaller than">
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
                  <Field label="Modified after">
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
                  <Field label="Modified before">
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

          <Field label="When a name is taken">
            <Select
              value={conflict}
              onChange={(v) => setConflict(v as never)}
              ariaLabel="What to do when a name is taken"
              options={[
                { value: "stop", label: "Stop and report it", hint: "Nothing is renamed" },
                { value: "skip", label: "Skip that file", hint: "Rename the rest" },
                { value: "suffix", label: "Add (2), (3)…", hint: "Keep both" },
                { value: "overwrite", label: "Overwrite it", hint: "Destroys what is there" },
              ]}
            />
          </Field>

          {conflict === "overwrite" && (
            <p className="text-[10.5px] leading-snug" style={{ color: "var(--collision)" }}>
              Overwriting destroys the file already at that name. It never applies
              to two selected files wanting the same name — one of them would
              simply be lost.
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
  return (
    <label className="flex flex-col gap-1 min-w-0 flex-1">
      <span className="text-[10.5px]" style={{ color: "var(--text-3)" }}>{label}</span>
      {children}
      {problem && (
        <span className="text-[10.5px] leading-snug" style={{ color: "var(--collision)" }}>
          Not valid yet: {problem}
        </span>
      )}
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Checkbox checked={checked} onChange={onChange} label={label} />;
}
