import { useEffect, useId, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { RULE_ORDER, ruleHint, ruleLabel } from "../lib/rules";
import type { RuleName } from "../types";
import { Popover } from "./ui";

interface Props {
  anchor: React.RefObject<HTMLButtonElement | null>;
  onPick: (kind: RuleName) => void;
  onClose: () => void;
}

export function RulePicker({ anchor, onPick, onClose }: Props) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const wanted = query.trim().toLowerCase();
  const matches = RULE_ORDER.filter((kind) => ruleLabel(kind).toLowerCase().includes(wanted));

  useEffect(() => inputRef.current?.focus({ preventScroll: true }), []);

  function moveTo(next: number) {
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveTo(Math.max(0, Math.min(active + 1, matches.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveTo(Math.max(active - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = matches[active];
      if (chosen) onPick(chosen);
    }
  }

  return (
    <Popover anchor={anchor} open onDismiss={onClose} width={250}>
      <div className="zr-menu-search">
        <input
          ref={inputRef}
          className="zr-input w-full"
          role="combobox"
          aria-expanded
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={matches[active] && `${listId}-${matches[active]}`}
          aria-label={t("rules_search")}
          placeholder={t("rules_search")}
          value={query}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div ref={listRef} id={listId} role="listbox" aria-label={t("rules")}>
        {matches.map((kind, i) => (
          <button
            key={kind}
            id={`${listId}-${kind}`}
            type="button"
            role="option"
            aria-selected={i === active}
            className="zr-menu-item"
            data-active={i === active}
            onMouseEnter={() => setActive(i)}
            onClick={() => onPick(kind)}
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
      {matches.length === 0 && (
        <div role="status" className="px-1.5 py-1.5 text-[12px]" style={{ color: "var(--text-3)" }}>
          {t("rules_no_match")}
        </div>
      )}
    </Popover>
  );
}
