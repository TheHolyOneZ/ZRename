import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatBatchTime, formatBytes, formatCount } from "../format";
import { defaultRule, summariseRule } from "../rules";
import { emptySummary, type RuleSpec } from "../../types";
import { applyLabel, blockingText, summaryLine } from "../summary";
import { en, type Key } from "./en";
import { ENGINE_TEXTS, explain, presetHint, presetName } from "./engine";
import { applyLanguage, currentLanguage, keyNames, LANGUAGES, matchLanguage, t, tn } from "./index";

afterEach(() => applyLanguage("en"));

const params = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
const code = (text: string) => (text.match(/`[^`]*`|\*\*/g) ?? []).sort();

describe("languages", () => {
  it.each(LANGUAGES.map((l) => [l.id, l.messages] as const))("%s fills the same gaps as English", (id, messages) => {
    expect(Object.keys(messages).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en) as Key[]) {
      expect(messages[key].trim(), `${id} ${key}`).not.toBe("");
      expect(params(messages[key]), `${id} ${key}`).toEqual(params(en[key]));
      expect(code(messages[key]), `${id} ${key}`).toEqual(code(en[key]));
      expect(messages[key], `${id} ${key}`).not.toContain("—");
    }
  });

  it("leaves almost nothing in English", () => {
    for (const { id, messages } of LANGUAGES.slice(1)) {
      const same = (Object.keys(en) as Key[]).filter((k) => messages[k] === en[k] && /[a-z]{4}/i.test(en[k]));
      expect(same.length, `${id}: ${same.join(", ")}`).toBeLessThan(16);
    }
  });

  it("picks the closest language the system asks for", () => {
    expect(matchLanguage(["de-AT", "en"])).toBe("de");
    expect(matchLanguage(["zh-Hans-CN"])).toBe("zh-CN");
    expect(matchLanguage(["zh_TW"])).toBe("zh-CN");
    expect(matchLanguage(["pt-PT"])).toBe("pt-BR");
    expect(matchLanguage(["pl", "fr-CA"])).toBe("fr");
    expect(matchLanguage(["pl"])).toBe("en");
  });

  it("follows the system when set to auto or to something unknown", () => {
    applyLanguage("de");
    expect(document.documentElement.lang).toBe("de");
    applyLanguage("auto");
    expect(currentLanguage()).toBe("en");
    applyLanguage("tlh" as never);
    expect(currentLanguage()).toBe("en");
  });

  it("counts the way each language does", () => {
    expect(tn("files", 1)).toBe("1 file");
    expect(tn("files", 1281)).toBe("1,281 files");
    applyLanguage("de");
    expect(tn("files", 1281)).toBe("1.281 Dateien");
    expect(formatCount(1281)).toBe("1.281");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBatchTime("2020-08-14T10-30-00")).toBe("14.08. 10:30");
    applyLanguage("fr");
    expect(tn("files", 0)).toBe("0 fichier");
    applyLanguage("zh-CN");
    expect(tn("files", 1)).toBe("1 个文件");
    applyLanguage("es");
    expect(tn("files", 1_000_000)).toMatch(/archivos$/);
  });

  it("names keys and leaves text from the user untouched", () => {
    applyLanguage("de");
    expect(keyNames("Ctrl+Enter")).toBe("Strg+Eingabe");
    expect(keyNames("F5")).toBe("F5");
    expect(t("preset_loaded", { name: "{n} $1 $&" })).toBe("„{n} $1 $&“ geladen");
  });

  it("describes rules and the plan in the chosen language", () => {
    applyLanguage("de");
    const rule = { ...defaultRule("replace"), find: "a", with: "b" } as RuleSpec;
    expect(summariseRule(rule)).toBe("Text „a“ → „b“");
    expect(summariseRule(defaultRule("number"))).toBe("ab 1, 2-stellig, am Ende");
    const plan = { ...emptySummary(), total: 9, changed: 3, collisions: 1, invalid: 2 };
    expect(summaryLine(plan)).toBe("3 werden geändert · 1 Konflikt · 2 ungültig");
    expect(applyLabel(plan)).toBe("3 Dateien umbenennen");
    expect(blockingText(plan)).toContain("1 Konflikt, 2 ungültige Namen");
    applyLanguage("en");
    expect(summaryLine(plan)).toBe("3 will change · 1 collision · 2 invalid");
    expect(applyLabel(plan)).toBe("Apply 3 renames");
  });
});

const SAMPLES: [string, string][] = [
  ["ok", "in Ordnung"],
  ["collision (target exists)", "Konflikt (Zielname existiert)"],
  ["collision with 2 other row(s)", "Konflikt mit 2 anderen Zeilen"],
  ["invalid: `?` is not allowed on NTFS", "ungültig: `?` ist auf NTFS nicht erlaubt"],
  ["invalid: the rules produced an empty name", "ungültig: die Regeln ergeben einen leeren Namen"],
  ["skipped: 1 token had no value", "übersprungen: 1 Platzhalter hatte keinen Wert"],
  ["skipped: unticked", "übersprungen: abgewählt"],
  ["one of the rules is not valid: unclosed group", "eine der Regeln ist nicht gültig: Klammer nicht geschlossen"],
  ["2 new file(s) were left alone: 0 will change · 2 collisions · 1 skipped", "2 neue Dateien wurden nicht umbenannt: 0 werden geändert · 2 Konflikte · 1 übersprungen"],
  ["preset error: there are no rules in /tmp/a.toml", "in /tmp/a.toml sind keine Regeln"],
  ["invalid repetition count range, the start must be <= the end", "die Wiederholung endet vor ihrem Anfang"],
  ["unclosed character class; missing ']'", "Zeichenklasse nicht geschlossen"],
  ["invalid back reference to group 2", "ungültiger Rückverweis"],
];

function rustSources(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((e) => {
      const path = join(dir, e.name);
      if (e.isDirectory()) return rustSources(path);
      return e.name.endsWith(".rs") ? readFileSync(path, "utf8") : "";
    })
    .join("\n");
}

describe("texts from the engine", () => {
  it("are translated, also when one sits inside another", () => {
    applyLanguage("de");
    for (const [from, to] of SAMPLES) expect(explain(from)).toBe(to);
    expect(explain("Permission denied (os error 13)")).toBe("Permission denied (os error 13)");
  });

  it("still exist in the engine word for word", () => {
    const rust = rustSources("crates/zrename-core/src") + rustSources("src-tauri/src");
    const missing = ENGINE_TEXTS.map((e) => e.written).filter((w) => w && !rust.includes(w));
    expect(missing).toEqual([]);
  });

  it("covers the presets that ship with the app and no others", () => {
    const rust = readFileSync("crates/zrename-core/src/presets.rs", "utf8").split("\\u{2192}").join("→");
    applyLanguage("zh-CN");
    for (const name of ["Photos → date-based", "TV episodes → S01E02", "Sanitise for USB/FAT32"]) {
      expect(rust).toContain(`"${name}"`);
      expect(presetName(name)).not.toBe(name);
      expect(presetHint({ name, description: "English" })).not.toBe("English");
    }
    expect(presetName("Mine")).toBe("Mine");
    expect(presetHint({ name: "Mine", description: "My words" })).toBe("My words");
  });
});
