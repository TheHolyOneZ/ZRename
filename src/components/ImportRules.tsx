import { tn, useT } from "../lib/i18n";
import { explain, presetName } from "../lib/i18n/engine";
import { ruleTitle, summariseRule } from "../lib/rules";
import { takeRules, useImportStore } from "../lib/rulesFile";
import { useRuleStore } from "../store/useRuleStore";
import { Modal } from "./Modal";

const SHOWN = 8;

export function ImportRules() {
  const t = useT();
  const file = useImportStore((s) => s.waiting);
  const mine = useRuleStore((s) => s.rules.length);
  const cancel = () => useImportStore.setState({ waiting: null });
  if (!file) return null;

  const rest = file.rules.length - SHOWN;
  return (
    <Modal open onClose={cancel} title={t("rules_import_title")} width={440}>
      <div className="flex flex-col gap-3 text-[12px]" style={{ color: "var(--text-2)" }}>
        <p>{tn("rules_import_found", file.rules.length, { name: presetName(file.name) })}</p>
        <ol className="flex flex-col gap-1 list-none">
          {file.rules.slice(0, SHOWN).map((rule, i) => (
            <li key={rule.id} className="flex items-baseline gap-2 min-w-0">
              <span className="tabular-nums shrink-0" style={{ color: "var(--text-3)" }}>{i + 1}</span>
              <span className="shrink-0" style={{ color: "var(--text)" }}>{ruleTitle(rule)}</span>
              <span className="text-[11px] min-w-0 break-words" style={{ color: "var(--text-3)" }}>
                {summariseRule(rule)}
                {!rule.enabled && ` · ${t("rules_import_off")}`}
              </span>
            </li>
          ))}
          {rest > 0 && <li style={{ color: "var(--text-3)" }}>{t("rules_import_more", { n: rest })}</li>}
        </ol>

        {file.problems.length > 0 && (
          <p style={{ color: "var(--warn)" }}>
            {tn("rules_import_problem", file.problems.length)}{" "}
            {file.problems.map((p) => explain(p.message)).join(", ")}
          </p>
        )}

        <p>{tn("rules_import_ask", mine)}</p>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button className="btn" onClick={cancel}>{t("cancel")}</button>
          <button className="btn" onClick={() => takeRules(file, "append")}>{t("rules_import_append")}</button>
          <button className="btn btn-accent" onClick={() => takeRules(file, "replace")}>
            {t("rules_import_replace")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
