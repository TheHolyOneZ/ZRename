import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultRule } from "../lib/rules";
import { defaultScanOptions, emptySummary, type ScanOptions } from "../types";
import { useRuleStore } from "./useRuleStore";
import { useSessionStore } from "./useSessionStore";
import { useSettingsStore } from "./useSettingsStore";
import { ERROR_MS, NOTICE_MS, toast, useToastStore } from "./useToastStore";

vi.hoisted(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
});

type Args = Record<string, unknown>;

const scan = {
  total: 1, files: 1, folders: 0, roots: ["/photos"], fsName: "ext4",
  caseInsensitive: false, maxPath: null, needsSanitising: false,
};

let calls: [string, Args][] = [];

function backend(answers: Record<string, (args: Args) => unknown> = {}) {
  mockIPC((cmd, args) => {
    const given = (args ?? {}) as Args;
    calls.push([cmd, given]);
    if (answers[cmd]) return answers[cmd](given);
    if (cmd === "check_filter") return null;
    if (cmd === "scan_paths") return scan;
    if (cmd === "list_history" || cmd === "list_presets") return [];
    if (cmd === "startup_args") return { paths: [], preset: null };
    return emptySummary();
  });
}

const called = (cmd: string) => calls.filter(([c]) => c === cmd).map(([, args]) => args);
const toasts = () => useToastStore.getState().toasts;

const refuseOpenGroup = ({ options }: Args) =>
  (options as ScanOptions).name_regex === "(S"
    ? { field: "name_regex", message: "unclosed group" }
    : null;

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  useToastStore.setState({ toasts: [] });
  useRuleStore.setState({ rules: [], selectedId: null });
  useSettingsStore.setState(useSettingsStore.getInitialState());
  useSessionStore.setState(useSessionStore.getInitialState());
});

afterEach(() => {
  vi.useRealTimers();
  clearMocks();
});

describe("toasts", () => {
  it("replaces a message that is already on screen", () => {
    toast.error("Could not write the plan", "first");
    toast.error("Could not write the plan", "second");
    toast.error("Could not undo");
    expect(toasts().map((t) => [t.message, t.detail])).toEqual([
      ["Could not write the plan", "second"],
      ["Could not undo", undefined],
    ]);
  });

  it("takes every message away again, errors later than the rest", () => {
    toast.info("Re-read from disk");
    toast.error("Could not undo");
    vi.advanceTimersByTime(NOTICE_MS);
    expect(toasts().map((t) => t.kind)).toEqual(["error"]);
    vi.advanceTimersByTime(ERROR_MS);
    expect(toasts()).toEqual([]);
  });
});

describe("a rule that is not valid yet", () => {
  it("is kept in the summary and raises no message while typing", async () => {
    const rule = defaultRule("replace");
    const problem = { id: rule.id, message: "unclosed group" };
    backend({ set_rules: () => ({ ...emptySummary(), total: 1, ruleProblems: [problem] }) });

    for (const find of ["(", "(\\", "(\\d"]) {
      useSessionStore.getState().replan([{ ...rule, find, regex: true } as never]);
      await vi.advanceTimersByTimeAsync(200);
    }

    expect(called("set_rules")).toHaveLength(3);
    expect(useSessionStore.getState().summary.ruleProblems).toEqual([problem]);
    expect(useSessionStore.getState().summary.canApply).toBe(false);
    expect(toasts()).toEqual([]);
  });
});

describe("a filter that is not valid yet", () => {
  it("stays in the field, is not used and is not remembered", async () => {
    backend({ check_filter: refuseOpenGroup });
    useSessionStore.setState({ scan });

    await useSessionStore.getState().setScanOptions({ name_regex: "S" });
    await useSessionStore.getState().setScanOptions({ name_regex: "(S" });

    const s = useSessionStore.getState();
    expect(s.scanOptions.name_regex).toBe("(S");
    expect(s.filterProblem?.field).toBe("name_regex");
    expect(called("set_scan_options")).toHaveLength(1);
    expect(useSettingsStore.getState().lastScanOptions?.name_regex).toBe("S");
    expect(toasts()).toEqual([]);

    await useSessionStore.getState().setScanOptions({ name_regex: "(S)" });
    expect(useSessionStore.getState().filterProblem).toBeNull();
    expect(called("set_scan_options")).toHaveLength(2);
  });

  it("does not stop another folder from opening", async () => {
    backend({ check_filter: refuseOpenGroup });
    useSessionStore.setState({
      scanOptions: { ...defaultScanOptions(), extensions: ["jpg"], name_regex: "(S" },
      filterProblem: { field: "name_regex", message: "unclosed group" },
    });

    await useSessionStore.getState().load(["/photos"]);

    const used = called("scan_paths")[0].options as ScanOptions;
    expect(used.name_regex).toBeNull();
    expect(used.extensions).toEqual(["jpg"]);
    expect(useSessionStore.getState().scan).toEqual(scan);
  });
});

describe("starting up", () => {
  it("hands the saved settings to the engine and drops a broken saved filter", async () => {
    backend({ check_filter: refuseOpenGroup });
    useSettingsStore.setState({
      placeholder: "unknown",
      missingToken: "skip",
      longPaths: false,
      lastRoots: ["/photos"],
      lastScanOptions: { ...defaultScanOptions(), recursive: true, name_regex: "(S" },
    });

    await useSessionStore.getState().init();

    expect(called("set_placeholder")[0]).toEqual({ placeholder: "unknown" });
    expect(called("set_missing_token")[0]).toEqual({ policy: "skip" });
    expect(called("set_long_paths")[0]).toEqual({ enabled: false });
    const used = called("scan_paths")[0].options as ScanOptions;
    expect(used.name_regex).toBeNull();
    expect(used.recursive).toBe(true);
    expect(toasts()).toEqual([]);
  });
});
