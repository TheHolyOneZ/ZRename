import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImportRules } from "../components/ImportRules";
import { useRuleStore } from "../store/useRuleStore";
import { useSessionStore } from "../store/useSessionStore";
import { useToastStore } from "../store/useToastStore";
import { emptySummary, type Preset, type RuleSpec, type RulesFile } from "../types";
import { applyLanguage } from "./i18n";
import { loadPreset } from "./presets";
import { defaultRule } from "./rules";
import { exportRules, fileStem, importRules, useImportStore } from "./rulesFile";

vi.hoisted(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let calls: [string, Record<string, unknown>][] = [];
let file: RulesFile;
let refuse = "";
let host: HTMLDivElement;
let root: Root;

const find = (text: string): RuleSpec => ({ ...defaultRule("replace"), find: text }) as RuleSpec;
const kinds = () => useRuleStore.getState().rules.map((r) => ("find" in r ? r.find : r.kind));
const button = (text: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent === text) as HTMLButtonElement;

beforeEach(() => {
  calls = [];
  refuse = "";
  file = { name: "Theirs", rules: [find("x"), { ...find("(y"), enabled: false }], problems: [] };
  mockIPC((cmd, args) => {
    calls.push([cmd, (args ?? {}) as Record<string, unknown>]);
    if (cmd === "plugin:dialog|open") return "/tmp/theirs.json";
    if (cmd === "plugin:dialog|save") return "/tmp/mine.json";
    if (cmd === "plugin:path|resolve_directory") return "/home/me";
    if (cmd === "plugin:path|join") return (args as { paths: string[] }).paths.join("/");
    if (cmd === "read_rules") {
      if (refuse) throw refuse;
      return file;
    }
    if (cmd === "export_rules") return "/tmp/mine.json";
    if (cmd === "check_filter") return null;
    return emptySummary();
  });
  useToastStore.setState({ toasts: [] });
  useImportStore.setState({ waiting: null });
  useSessionStore.setState({ presetName: "Mine" });
  useRuleStore.getState().setRules([find("a"), find("b")]);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<ImportRules />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  clearMocks();
  applyLanguage("en");
});

describe("importing rules", () => {
  it("asks first and leaves the list alone when cancelled", async () => {
    await act(importRules);
    expect(kinds()).toEqual(["a", "b"]);
    expect(host.textContent).toContain("“Theirs” holds 2 rules:");
    expect(host.textContent).toContain("You already have 2 rules");
    expect(host.textContent).toContain("off");
    act(() => button("Cancel").click());
    expect(kinds()).toEqual(["a", "b"]);
    expect(host.textContent).toBe("");
  });

  it("replaces the list or adds to its end, in order", async () => {
    await act(importRules);
    act(() => button("Add to the end").click());
    expect(kinds()).toEqual(["a", "b", "x", "(y"]);
    expect(useSessionStore.getState().presetName).toBe("Mine");

    await act(importRules);
    act(() => button("Replace").click());
    expect(kinds()).toEqual(["x", "(y"]);
    expect(useRuleStore.getState().rules[1].enabled).toBe(false);
    expect(useSessionStore.getState().presetName).toBeNull();
  });

  it("does not ask when there is nothing to lose", async () => {
    act(() => useRuleStore.getState().setRules([]));
    await act(importRules);
    expect(kinds()).toEqual(["x", "(y"]);
    expect(useImportStore.getState().waiting).toBeNull();
  });

  it("says which imported rules still need fixing", async () => {
    file.problems = [{ id: file.rules[1].id, message: "unclosed group" }];
    act(() => applyLanguage("de"));
    await act(importRules);
    expect(host.textContent).toContain("Klammer nicht geschlossen");
  });

  it("keeps the rules and explains itself when the file is not usable", async () => {
    refuse = "preset error: there are no rules in /tmp/theirs.json";
    await act(importRules);
    expect(kinds()).toEqual(["a", "b"]);
    const [shown] = useToastStore.getState().toasts;
    expect(shown.message).toBe("Nothing was imported, your rules are unchanged");
    expect(shown.detail).toBe("there are no rules in /tmp/theirs.json");
  });
});

describe("exporting rules", () => {
  it("writes the whole list in the chosen format under a matching name", async () => {
    await exportRules("json");
    const saved = calls.find(([c]) => c === "export_rules")![1];
    expect(saved.format).toBe("json");
    expect((saved.preset as Preset).rules).toEqual(useRuleStore.getState().rules);
    const dialog = calls.find(([c]) => c === "plugin:dialog|save")![1] as { options: { defaultPath: string } };
    expect(dialog.options.defaultPath).toBe("/home/me/mine.json");
  });

  it("makes usable file names from any language", () => {
    expect(fileStem("Photos → date-based")).toBe("photos-date-based");
    expect(fileStem("照片 → 按日期命名")).toBe("照片-按日期命名");
    expect(fileStem("  /:*  ")).toBe("rules");
  });
});

describe("loading a preset", () => {
  it("also uses what the preset says about taken names", async () => {
    act(() => loadPreset({ name: "USB", conflict: "suffix", rules: [find("z")] }));
    expect(kinds()).toEqual(["z"]);
    expect(useSessionStore.getState().conflict).toBe("suffix");
    await vi.waitFor(() =>
      expect(calls.find(([c]) => c === "set_conflict_policy")?.[1]).toEqual({ policy: "suffix" }),
    );
  });
});
