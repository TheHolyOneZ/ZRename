import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
    expect(menu.dataset.placed).toBe("true");
    expect(menu.style.visibility).toBe("visible");
    const labels = Array.from(menu.querySelectorAll("[role=option]")).map((o) => o.textContent);
    expect(labels).toEqual(["Name (natural)", "Name (exact)", "Size"]);
  });

  it("opens in place with no fade, which WebKitGTK sometimes painted without text", () => {
    const menu = openMenu();
    expect(menu.classList.contains("fade-in")).toBe(false);
    expect(menu.style.animation).toBe("");
    expect(menu.style.top).not.toBe("-9999px");
    expect(menu.style.left).not.toBe("-9999px");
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
