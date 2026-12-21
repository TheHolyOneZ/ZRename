import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Select } from "./ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OPTIONS = [
  { value: "natural", label: "Name (natural)" },
  { value: "name", label: "Name (exact)" },
  { value: "size", label: "Size" },
];

function Harness() {
  const [value, setValue] = useState("natural");
  return <Select value={value} onChange={setValue} options={OPTIONS} ariaLabel="Order by" />;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function openMenu(): HTMLElement {
  const button = host.querySelector<HTMLButtonElement>("[role=combobox]");
  if (!button) throw new Error("no select button");
  act(() => button.click());
  const menu = document.querySelector<HTMLElement>("[data-zr-popover]");
  if (!menu) throw new Error("menu did not open");
  return menu;
}

describe("Select", () => {
  it("shows every option label as soon as it opens", () => {
    const menu = openMenu();
    expect(menu.style.visibility).toBe("");
    const labels = Array.from(menu.querySelectorAll("[role=option]")).map((o) => o.textContent);
    expect(labels).toEqual(["Name (natural)", "Name (exact)", "Size"]);
    expect(menu.querySelector(".truncate")).toBeNull();
  });

  it("marks the current entry in the very first render", () => {
    const seen: (string | null)[] = [];
    const watch = new MutationObserver((changes) => {
      for (const c of changes) if (c.attributeName === "data-active") seen.push(c.oldValue);
    });
    watch.observe(document.body, { subtree: true, attributes: true, attributeOldValue: true });
    const menu = openMenu();
    const changed = watch.takeRecords().filter((c) => c.attributeName === "data-active");
    watch.disconnect();
    expect(changed).toEqual([]);
    expect(seen).toEqual([]);
    expect(menu.querySelector("[data-active=true]")?.textContent).toBe("Name (natural)");
  });

  it("repaints itself after it is on screen, because WebKitGTK can lose the first text", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout"] });
    try {
      const menu = openMenu();
      expect(menu.dataset.repaint).toBeUndefined();
      vi.advanceTimersToNextFrame();
      expect(menu.dataset.repaint).toBeUndefined();
      vi.advanceTimersToNextFrame();
      expect(menu.dataset.repaint).toBe("first");
      vi.advanceTimersByTime(200);
      expect(menu.dataset.repaint).toBe("done");
    } finally {
      vi.useRealTimers();
    }
  });

  it("picks an option and closes", () => {
    const menu = openMenu();
    const size = Array.from(menu.querySelectorAll<HTMLButtonElement>("[role=option]")).find(
      (o) => o.textContent === "Size",
    );
    act(() => size?.click());
    expect(document.querySelector("[data-zr-popover]")).toBeNull();
    expect(host.querySelector("[role=combobox]")?.textContent).toContain("Size");
  });
});
