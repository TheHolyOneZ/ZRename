import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyLanguage } from "../lib/i18n";
import { defaultRule } from "../lib/rules";
import { useRuleStore } from "../store/useRuleStore";
import type { RuleSpec } from "../types";
import { RuleEditor } from "./RuleEditor";

vi.hoisted(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Harness() {
  const rule = useRuleStore((s) => s.rules[0]);
  return rule ? <RuleEditor rule={rule} /> : null;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockIPC(() => null);
  useRuleStore.getState().setRules([defaultRule("replace")]);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  clearMocks();
});

const box = (label: string) => host.querySelector<HTMLButtonElement>(`[role=checkbox][aria-label="${label}"]`);
const scope = () => (useRuleStore.getState().rules[0] as RuleSpec).scope;
const click = (label: string) => {
  const b = box(label);
  if (!b) throw new Error(`no ${label} box`);
  act(() => b.click());
};

describe("apply to", () => {
  it("offers as one only while name and extension are both ticked", () => {
    expect(box("as one")).toBeNull();
    click("extension");
    expect(box("as one")).not.toBeNull();
    expect(host.textContent).toContain("Tick “as one”");

    click("as one");
    expect(scope()).toEqual({ stem: true, ext: true, whole: true });
    expect(host.textContent).toContain("dot included, so a pattern can reach across the dot");
  });

  it("drops as one when name or extension is unticked", () => {
    click("extension");
    click("as one");
    click("name");
    expect(scope()).toEqual({ stem: false, ext: true, whole: false });
    expect(box("as one")).toBeNull();

    click("name");
    expect(scope().whole).toBe(false);
  });
});

describe("language", () => {
  it("changes on screen without a restart and keeps the rule", () => {
    click("extension");
    act(() => applyLanguage("zh-CN"));
    expect(box("扩展名")?.getAttribute("aria-checked")).toBe("true");
    expect(host.textContent).toContain("规则 · 查找和替换");
    act(() => applyLanguage("en"));
    expect(box("extension")?.getAttribute("aria-checked")).toBe("true");
  });
});
