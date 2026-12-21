import {
  DndContext, PointerSensor, closestCenter, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ArrowDownUp, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { RULE_ORDER, ruleHint, ruleLabel } from "../lib/rules";
import { exportRules, importRules } from "../lib/rulesFile";
import { useRuleStore } from "../store/useRuleStore";
import { RuleCard } from "./RuleCard";
import { Popover } from "./ui";

export function RuleStack() {
  const t = useT();
  const { rules, selectedId, move, add } = useRuleStore();
  const [addOpen, setAddOpen] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const closeAdd = useCallback(() => setAddOpen(false), []);
  const [fileOpen, setFileOpen] = useState(false);
  const fileRef = useRef<HTMLButtonElement>(null);
  const closeFile = useCallback(() => setFileOpen(false), []);

  const fileActions = [
    { label: t("rules_export_toml"), hint: t("rules_export_toml_hint"), needsRules: true, run: () => exportRules("toml") },
    { label: t("rules_export_json"), hint: t("rules_export_json_hint"), needsRules: true, run: () => exportRules("json") },
    { label: t("rules_import"), hint: t("rules_import_hint"), needsRules: false, run: importRules },
  ];

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  useEffect(() => {
    const open = () => setAddOpen(true);
    window.addEventListener("zrename:add-rule", open);
    return () => window.removeEventListener("zrename:add-rule", open);
  }, []);

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    move(
      rules.findIndex((r) => r.id === active.id),
      rules.findIndex((r) => r.id === over.id),
    );
  }

  return (
    <div className="flex flex-col shrink-0">
      <div className="flex items-center justify-between px-3 py-2 shrink-0">
        <span className="label">{t("rules")}</span>
        <div className="relative flex items-center gap-0.5">
          <button
            ref={fileRef}
            className="btn btn-ghost !p-1"
            onClick={() => setFileOpen((v) => !v)}
            title={t("rules_menu")}
            aria-label={t("rules_menu")}
          >
            <ArrowDownUp size={12} />
          </button>
          <Popover anchor={fileRef} open={fileOpen} onDismiss={closeFile} width={250} align="left">
            <div>
              {fileActions.map((a) => {
                const off = a.needsRules && rules.length === 0;
                return (
                  <button
                    key={a.label}
                    className="zr-menu-item"
                    disabled={off}
                    style={{ opacity: off ? 0.4 : 1 }}
                    onClick={() => {
                      setFileOpen(false);
                      a.run();
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block">{a.label}</span>
                      <span className="block text-[10.5px] leading-snug" style={{ color: "var(--text-3)" }}>
                        {a.hint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Popover>
          <button
            ref={addRef}
            className="btn btn-ghost !py-0.5 !px-1.5 text-[11px]"
            onClick={() => setAddOpen((v) => !v)}
          >
            <Plus size={12} />
            {t("rules_add")}
          </button>
          <Popover anchor={addRef} open={addOpen} onDismiss={closeAdd} width={250}>
            <div>
              {RULE_ORDER.map((kind) => (
                <button
                  key={kind}
                  className="zr-menu-item"
                  onClick={() => {
                    add(kind);
                    setAddOpen(false);
                  }}
                >
                  <span className="min-w-0">
                    <span className="block">{ruleLabel(kind)}</span>
                    <span className="block text-[10.5px] leading-snug" style={{ color: "var(--text-3)" }}>
                      {ruleHint(kind)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </Popover>
        </div>
      </div>

      <div className="px-2 pb-2">
        {rules.length === 0 ? (
          <button
            className="w-full rounded-[10px] py-6 px-3 text-[11.5px] leading-snug transition-colors"
            style={{ border: "1px dashed var(--border-strong)", color: "var(--text-3)" }}
            onClick={() => setAddOpen(true)}
          >
            {t("rules_empty")}
            <br />
            {t("rules_empty_hint")}
          </button>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={rules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-1.5">
                {rules.map((rule, i) => (
                  <RuleCard
                    key={rule.id}
                    rule={rule}
                    position={i + 1}
                    count={rules.length}
                    selected={rule.id === selectedId}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  );
}
