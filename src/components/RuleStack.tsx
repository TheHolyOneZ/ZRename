import {
  DndContext, PointerSensor, closestCenter, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ArrowDownUp, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { matchesRule } from "../lib/rules";
import { exportRules, importRules } from "../lib/rulesFile";
import { useRuleStore } from "../store/useRuleStore";
import { RuleCard } from "./RuleCard";
import { RulePicker } from "./RulePicker";
import { Popover } from "./ui";

export function RuleStack() {
  const t = useT();
  const { rules, selectedId, query, setQuery, move, add } = useRuleStore();
  const shown = rules.filter((r) => matchesRule(r, query));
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
      <div
        className="sticky top-0 z-20 flex items-center gap-1.5 px-2 py-2 shrink-0"
        style={{ background: "var(--surface-2)" }}
      >
        <div className="relative flex-1 min-w-0">
          <Search
            size={12}
            className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--text-3)" }}
          />
          <input
            className="zr-input zr-rule-search"
            aria-label={t("rules_filter")}
            placeholder={t("rules_filter")}
            value={query}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !e.nativeEvent.isComposing) setQuery("");
            }}
          />
        </div>
        <div className="relative flex items-center gap-0.5 shrink-0">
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
          {addOpen && (
            <RulePicker
              anchor={addRef}
              onClose={closeAdd}
              onPick={(kind) => {
                add(kind);
                closeAdd();
              }}
            />
          )}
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
        ) : shown.length === 0 ? (
          <div role="status" className="px-1 py-1.5 text-[12px]" style={{ color: "var(--text-3)" }}>
            {t("rules_no_match")}
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={shown.map((r) => r.id)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-1.5">
                {shown.map((rule) => (
                  <RuleCard
                    key={rule.id}
                    rule={rule}
                    position={rules.indexOf(rule) + 1}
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
