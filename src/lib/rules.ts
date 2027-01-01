import type { CaseStyle, RuleKind, RuleName, RuleProblem, RuleSpec, Scope } from "../types";
import { t, tn } from "./i18n";
import { explain } from "./i18n/engine";

export const ruleLabel = (kind: RuleName): string => t(`rule_${kind}`);

export const ruleHint = (kind: RuleName): string => t(`rule_${kind}_hint`);

export const RULE_ORDER: RuleName[] = [
  "replace", "case", "insert", "remove", "trim",
  "number", "extension", "sanitise", "template", "move_into", "csv_map",
];

export function ruleTitle(rule: RuleSpec): string {
  return rule.label?.trim() || ruleLabel(rule.kind);
}

export function matchesRule(rule: RuleSpec, query: string): boolean {
  return ruleTitle(rule).toLowerCase().includes(query.trim().toLowerCase());
}

export function cleanLabel(text: string): string | undefined {
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed.slice(0, MAX_LABEL) : undefined;
}

export const MAX_LABEL = 80;

export const defaultScope = (): Scope => ({ stem: true, ext: false });

export function newId(): string {
  return crypto.randomUUID();
}

export function defaultRule(kind: RuleName): RuleSpec {
  const base = { id: newId(), enabled: true, scope: defaultScope() };
  const body = ((): RuleKind => {
    switch (kind) {
      case "replace":
        return { kind, find: "", with: "", regex: false, case_sensitive: false, all: true };
      case "case":
        return { kind, style: "lower" };
      case "insert":
        return { kind, text: "", at: "prefix" };
      case "remove":
        return { kind, what: "chars", chars: "" };
      case "trim":
        return { kind, whitespace: true, chars: "", collapse_spaces: true };
      case "number":
        return {
          kind, start: 1, step: 1, pad: 2, reset_per_folder: false,
          sort: "natural", descending: false, at: "suffix",
        };
      case "extension":
        return { kind, mode: "lower" };
      case "sanitise":
        return {
          kind, illegal: true, collapse_spaces: true, transliterate: false,
          replacement: "_", trim_dots_spaces: true,
        };
      case "template":
        return { kind, template: "" };
      case "move_into":
        return { kind, template: "" };
      case "csv_map":
        return { kind, path: "", match_full_name: false };
    }
  })();
  return { ...base, ...body } as RuleSpec;
}

function ellipsis(s: string, max = 22): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}

const quoted = (text: string, max?: number): string => t("quoted", { text: ellipsis(text, max) });

export function styleLabel(style: CaseStyle): string {
  switch (style) {
    case "lower": return t("style_lower");
    case "upper": return t("style_upper");
    case "title": return t("style_title");
    case "sentence": return t("style_sentence");
    case "camel": return "camelCase";
    case "pascal": return "PascalCase";
    case "snake": return "snake_case";
    case "kebab": return "kebab-case";
  }
}

function positionLabel(r: { at: string; index?: number; marker?: string }): string {
  switch (r.at) {
    case "prefix": return t("sum_at_start");
    case "suffix": return t("sum_at_end");
    case "index": return t("sum_at_index", { n: r.index ?? 0 });
    case "before": return t("sum_before", { marker: ellipsis(r.marker ?? "", 10) });
    case "after": return t("sum_after", { marker: ellipsis(r.marker ?? "", 10) });
    default: return "";
  }
}

export function summariseRule(rule: RuleSpec): string {
  const base = describeRule(rule);
  const kept = rule.protect ?? [];
  if (kept.length === 0) return base;
  return `${base} · ${t("sum_keeps", { what: kept.map((p) => quoted(p, 14)).join(", ") })}`;
}

function describeRule(rule: RuleSpec): string {
  const unset = t("sum_unset");
  switch (rule.kind) {
    case "replace": {
      if (!rule.find) return unset;
      const mode = rule.regex ? t("sum_regex") : t("sum_text");
      const to = rule.with ? quoted(rule.with) : t("sum_nothing");
      return `${mode} ${quoted(rule.find)} → ${to}`;
    }
    case "case":
      return styleLabel(rule.style);
    case "insert":
      return rule.text ? `${quoted(rule.text)} ${positionLabel(rule)}` : unset;
    case "remove":
      switch (rule.what) {
        case "range": return t("sum_range", { from: rule.from, to: rule.to });
        case "chars": return rule.chars ? t("sum_chars", { text: ellipsis(rule.chars) }) : unset;
        case "word": return rule.word ? t(rule.all ? "sum_word_all" : "sum_word_once", { text: ellipsis(rule.word) }) : unset;
        case "digits": return t("sum_digits");
        case "duplicates": return rule.text ? t("sum_repeats", { text: ellipsis(rule.text) }) : unset;
      }
      return "";
    case "trim": {
      const bits: string[] = [];
      if (rule.whitespace) bits.push(t("sum_whitespace"));
      if (rule.chars) bits.push(quoted(rule.chars, 8));
      if (rule.collapse_spaces) bits.push(t("sum_collapse"));
      return bits.length ? bits.join(", ") : t("sum_none_selected");
    }
    case "number": {
      const bits = [t("sum_from", { n: rule.start })];
      if (rule.step !== 1) bits.push(t("sum_step", { n: rule.step }));
      if (rule.pad > 1) bits.push(t("sum_padded", { n: rule.pad }));
      if (rule.reset_per_folder) bits.push(t("sum_per_folder"));
      bits.push(positionLabel(rule));
      return bits.join(", ");
    }
    case "extension":
      switch (rule.mode) {
        case "set": return rule.ext ? t("sum_ext_set", { ext: rule.ext }) : unset;
        case "fill": return rule.ext ? t("sum_ext_fill", { ext: rule.ext }) : unset;
        case "lower": return t("style_lower");
        case "upper": return t("style_upper");
        case "remove": return t("sum_ext_removed");
      }
      return "";
    case "sanitise": {
      const bits: string[] = [];
      if (rule.illegal) bits.push(t("sum_illegal"));
      if (rule.transliterate) bits.push(t("sum_transliterate"));
      if (rule.collapse_spaces) bits.push(t("sum_collapse"));
      if (rule.trim_dots_spaces) bits.push(t("sum_trim_dots"));
      return bits.length ? bits.join(", ") : t("sum_none_selected");
    }
    case "template":
      return rule.template ? ellipsis(rule.template, 30) : unset;
    case "move_into":
      return rule.template ? `→ ${ellipsis(rule.template, 26)}` : unset;
    case "csv_map":
      return rule.path ? ellipsis(rule.path.split(/[\\/]/).pop() ?? rule.path, 26) : t("sum_no_file");
  }
}

export function isConfigured(rule: RuleSpec): boolean {
  switch (rule.kind) {
    case "replace": return rule.find.length > 0;
    case "insert": return rule.text.length > 0;
    case "template":
    case "move_into": return rule.template.length > 0;
    case "csv_map": return rule.path.length > 0;
    case "remove":
      if (rule.what === "chars") return rule.chars.length > 0;
      if (rule.what === "word") return rule.word.length > 0;
      if (rule.what === "duplicates") return rule.text.length > 0;
      return true;
    case "extension":
      if (rule.mode === "set" || rule.mode === "fill") return rule.ext.length > 0;
      return true;
    default:
      return true;
  }
}

export function describeProblems(rules: RuleSpec[], problems: RuleProblem[]): string {
  if (problems.length === 0) return "";
  const at = rules.findIndex((r) => r.id === problems[0].id);
  const why = explain(problems[0].message);
  const first =
    at < 0
      ? t("problem_some_rule", { why })
      : t("problem_rule", { n: at + 1, name: ruleTitle(rules[at]), why });
  const rest = problems.length - 1;
  return rest > 0 ? `${first} ${tn("problem_more", rest)}` : first;
}

export function scopeLabel(scope: Scope): string {
  if (scope.stem && scope.ext) return t(scope.whole ? "scope_whole" : "scope_both");
  return t(scope.ext ? "scope_ext" : "scope_name");
}
