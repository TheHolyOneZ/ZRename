import type { Summary } from "../types";
import { t, tn } from "./i18n";

export function summaryLine(s: Summary): string {
  if (s.total === 0) return t("bar_nothing");
  const parts = [tn("bar_change", s.changed)];
  if (s.collisions) parts.push(tn("bar_collisions", s.collisions));
  if (s.invalid) parts.push(tn("bar_invalid", s.invalid));
  if (s.tooLong) parts.push(tn("bar_too_long", s.tooLong));
  if (s.reserved) parts.push(tn("bar_reserved", s.reserved));
  if (s.skipped) parts.push(tn("bar_skipped", s.skipped));
  return parts.join(" · ");
}

export function applyLabel(s: Summary): string {
  return s.total === 0 ? t("bar_apply") : tn("bar_apply", s.changed);
}

export function blockingText(s: Summary): string {
  const bits: string[] = [];
  if (s.collisions) bits.push(tn("bar_collisions", s.collisions));
  if (s.invalid) bits.push(tn("bar_invalid_names", s.invalid));
  if (s.tooLong) bits.push(tn("bar_too_long", s.tooLong));
  if (s.reserved) bits.push(tn("bar_reserved", s.reserved));
  return t("bar_blocking", { what: bits.join(", ") });
}
