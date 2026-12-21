import { t, tn, type Key } from "./index";

type Match = RegExpExecArray;

export interface EngineText {
  pattern: RegExp;
  say: (m: Match) => string;
  written?: string;
}

const same = (pattern: RegExp, key: Key, written?: string): EngineText => ({
  pattern,
  say: () => t(key),
  written,
});

const COUNTS = {
  "will change": "bar_change", collision: "bar_collisions", collisions: "bar_collisions",
  invalid: "bar_invalid", "too long": "bar_too_long", reserved: "bar_reserved", skipped: "bar_skipped",
} as const;

export const ENGINE_TEXTS: EngineText[] = [
  { pattern: /^preset error: ([^]*)$/, say: (m) => explain(m[1]), written: "preset error: {0}" },
  { pattern: /^invalid regex in rule: ([^]*)$/, say: (m) => explain(m[1]), written: "invalid regex in rule: {0}" },

  same(/^ok$/, "status_ok"),
  same(/^unchanged$/, "status_unchanged"),
  same(/^collision \(target exists\)$/, "status_exists", "collision (target exists)"),
  { pattern: /^collision with (\d+) other row\(s\)$/, say: (m) => tn("status_collision", Number(m[1])), written: "collision with {} other row(s)" },
  { pattern: /^invalid: (.*)$/, say: (m) => t("status_invalid", { why: explain(m[1]) }), written: "invalid: {reason}" },
  { pattern: /^too long: (\d+) of (\d+)$/, say: (m) => t("status_too_long", { actual: m[1], limit: m[2] }), written: "too long: {actual} of {limit}" },
  { pattern: /^reserved name: (.*)$/, say: (m) => t("status_reserved", { name: m[1] }), written: "reserved name: {name}" },
  { pattern: /^skipped: (.*)$/, say: (m) => t("status_skipped", { why: explain(m[1]) }), written: "skipped: {reason}" },

  same(/^the rules produced an empty name$/, "why_empty_name", "the rules produced an empty name"),
  { pattern: /^`(.*)` is not a usable file name$/, say: (m) => t("why_not_usable", { name: m[1] }), written: "`{raw}` is not a usable file name" },
  { pattern: /^control character (U\+[0-9A-F]+) is not allowed on (.+)$/, say: (m) => t("why_control", { code: m[1], fs: m[2] }), written: "control character U+{:04X}" },
  { pattern: /^`(.+)` is not allowed on (.+)$/, say: (m) => t("why_not_allowed", { char: m[1], fs: m[2] }), written: "{shown} is not allowed on {}" },
  { pattern: /^(.+) would reduce `(.*)` to an empty name$/, say: (m) => t("why_reduced", { fs: m[1], name: m[2] }), written: "{} would reduce `{raw}` to an empty name" },
  same(/^target already taken$/, "why_taken", "target already taken"),
  same(/^no free suffix$/, "why_no_suffix", "no free suffix"),
  same(/^unticked$/, "why_unticked", "\"unticked\""),
  { pattern: /^(\d+) tokens? had no value$/, say: (m) => tn("why_tokens", Number(m[1])), written: "{} token{} had no value" },
  same(/^the regex took too long on this name$/, "why_slow_regex", "the regex took too long on this name"),

  same(/^nothing to apply$/, "why_nothing_to_apply", "nothing to apply"),
  { pattern: /^(\d+) row\(s\) still need attention$/, say: (m) => tn("why_rows_left", Number(m[1])), written: "{} row(s) still need attention" },
  { pattern: /^one of the rules is not valid: (.*)$/, say: (m) => t("why_rule_invalid", { why: explain(m[1]) }), written: "one of the rules is not valid: {}" },
  same(/^no batch to undo$/, "why_no_batch", "no batch to undo"),
  { pattern: /^(.+) already exists\. Choose that file to replace it, or use another name\.$/, say: (m) => t("why_file_exists", { path: m[1] }), written: "{} already exists. Choose that file to replace it, or use another name." },
  { pattern: /^(\d+) new file\(s\) were left alone: (.*)$/, say: (m) => tn("why_new_files", Number(m[1]), { why: explain(m[2]) }), written: "{} new file(s) were left alone: {}" },
  { pattern: /^there are no rules in (.+)$/, say: (m) => t("why_no_rules_in", { path: m[1] }), written: "there are no rules in {}" },
  { pattern: /^(.+) is too big to be a rules file$/, say: (m) => t("why_too_big", { path: m[1] }), written: "{} is too big to be a rules file" },
  { pattern: /^leave-alone pattern: (.*)$/, say: (m) => t("why_leave_alone", { why: explain(m[1]) }), written: "leave-alone pattern: {e}" },
  {
    pattern: /^\d+ will change( · \d+ (collisions?|invalid|too long|reserved|skipped))*$/,
    say: (m) =>
      m[0]
        .split(" · ")
        .map((part) => {
          const [, n, what] = /^(\d+) (.+)$/.exec(part)!;
          return tn(COUNTS[what as keyof typeof COUNTS], Number(n));
        })
        .join(" · "),
    written: "{} will change",
  },

  same(/^unclosed group$/, "re_group"),
  same(/^unopened group$/, "re_group_unopened"),
  same(/^unclosed character class/, "re_class"),
  same(/^invalid (character class range|character range|range;|character class$)/, "re_range"),
  same(/^invalid repetition count range/, "re_repeat_range"),
  same(/^(repetition operator missing expression|target of repeat operator is invalid)$/, "re_repeat_missing"),
  same(/^unclosed counted repetition$/, "re_repeat_open"),
  same(/^repetition quantifier expects a valid decimal$/, "re_repeat_number"),
  same(/^(unrecognized escape sequence|invalid escape)/, "re_escape"),
  same(/^(incomplete escape sequence|backslash without following character|dangling '\\')/, "re_escape_end"),
  same(/^invalid back reference/, "re_backref"),
  same(/^(unrecognized flag|unknown group flag|duplicate flag|expected flag|dangling flag|flag negation)/, "re_flag"),
  same(/^((empty|unclosed|duplicate) capture group name|invalid capture group character|could not parse group name|invalid group name)/, "re_name"),
  same(/^Unicode property (value )?not found$/, "re_property"),
  same(/^unclosed alternate group/, "re_alternates"),
  same(/^unopened alternate group/, "re_alternates_unopened"),
];

export function explain(text: string): string {
  for (const { pattern, say } of ENGINE_TEXTS) {
    const m = pattern.exec(text);
    if (m) return say(m);
  }
  return text;
}

const STARTERS: Record<string, [Key, Key]> = {
  "Photos → date-based": ["starter_photos", "starter_photos_hint"],
  "TV episodes → S01E02": ["starter_tv", "starter_tv_hint"],
  "Sanitise for USB/FAT32": ["starter_usb", "starter_usb_hint"],
};

export function presetName(name: string): string {
  return STARTERS[name] ? t(STARTERS[name][0]) : name;
}

export function presetHint(preset: { name: string; description?: string | null }): string | undefined {
  return STARTERS[preset.name] ? t(STARTERS[preset.name][1]) : (preset.description ?? undefined);
}
