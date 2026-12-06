import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  parseThemePreference,
  resolveTheme,
  THEME_INIT_SCRIPT,
} from "../lib/theme";

const css = readFileSync(
  new URL("../app/globals.css", import.meta.url),
  "utf8",
);

type Rgb = number[];
type Token = { rgb: Rgb; alpha: number };

// OKLCH -> sRGB (0-255), via OKLab and linear sRGB.
function oklch(l: number, c: number, hue: number): Rgb {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return linear.map((v) => {
    const x = Math.min(1, Math.max(0, v));
    const g = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return g * 255;
  });
}

// Reads `oklch(L C H)` and `oklch(L C H / A)`; L and A may be percentages.
function parseColor(value: string): Token | null {
  const m = value.match(
    /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/,
  );
  if (!m) return null;
  const num = (v: string) => (v.endsWith("%") ? parseFloat(v) / 100 : +v);
  return {
    rgb: oklch(num(m[1]), +m[2], +m[3]),
    alpha: m[4] ? num(m[4]) : 1,
  };
}

function tokens(selector: ":root" | ".dark") {
  const body = css.split(`\n${selector} {`)[1]?.split("}")[0];
  assert.ok(body, `missing ${selector} block`);
  const result: Record<string, Token> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    const token = parseColor(m[2].trim());
    if (token) result[m[1]] = token;
  }
  return result;
}

const mix = (top: Rgb, bottom: Rgb, alpha: number): Rgb =>
  top.map((v, i) => v * alpha + bottom[i] * (1 - alpha));
function luminance(color: Rgb) {
  const [r, g, b] = color.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: Rgb, b: Rgb) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const SURFACES = ["background", "card", "muted", "sidebar"];

// [foreground token, background tokens, minimum ratio]
const PAIRS: [string, string[], number][] = [
  ["foreground", SURFACES, 4.5],
  ["muted-foreground", SURFACES, 4.5],
  ["primary-text", SURFACES, 4.5],
  ["destructive", SURFACES, 4.5],
  ["success", SURFACES, 4.5],
  ["warning", SURFACES, 4.5],
  ["primary-foreground", ["primary", "primary-hover"], 4.5],
  ["input", ["background", "card"], 3],
  ["ring", ["background", "card", "sidebar"], 3],
  ["waveform", ["background", "card"], 3],
  ["waveform-progress", ["background", "card"], 3],
];

for (const [name, selector, tint] of [
  ["light", ":root", 0.1],
  ["dark", ".dark", 0.2],
] as const) {
  test(`${name} theme colors meet WCAG contrast`, () => {
    const t = tokens(selector);
    const color = (token: string) => {
      assert.ok(t[token], `missing --${token}`);
      return t[token].rgb;
    };
    // A translucent token is judged as it appears: over the surface behind it.
    const shown = (token: string, surface: Rgb) =>
      mix(color(token), surface, t[token].alpha);
    const check = (label: string, fg: Rgb, bg: Rgb, min: number) => {
      const ratio = contrast(fg, bg);
      assert.ok(ratio >= min, `${label}: ${ratio.toFixed(2)} < ${min}`);
    };

    for (const [fg, backgrounds, min] of PAIRS) {
      for (const bg of backgrounds) {
        check(`${fg} on ${bg}`, shown(fg, color(bg)), color(bg), min);
      }
    }
    // Tinted fills used by destructive buttons and the active nav item.
    for (const surface of ["background", "card"]) {
      const bg = mix(color("destructive"), color(surface), tint);
      check(`destructive on its tint over ${surface}`, color("destructive"), bg, 4.5);
    }
    const active = mix(color("primary"), color("sidebar"), 0.05);
    check("primary text on active nav item", color("primary-text"), active, 4.5);
  });
}

test("resolveTheme follows the system only for the system preference", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(parseThemePreference("nonsense"), "system");
  assert.equal(parseThemePreference(null), "system");
});

test("the pre-paint script agrees with resolveTheme", () => {
  for (const stored of ["light", "dark", "system", null, "blocked"]) {
    for (const systemDark of [true, false]) {
      let dark: boolean | undefined;
      runInNewContext(THEME_INIT_SCRIPT, {
        localStorage: {
          getItem: () => {
            if (stored === "blocked") throw new Error("blocked");
            return stored;
          },
        },
        matchMedia: () => ({ matches: systemDark }),
        document: {
          documentElement: {
            classList: { toggle: (_: string, on: boolean) => (dark = on) },
          },
        },
      });
      const expected = resolveTheme(parseThemePreference(stored), systemDark);
      assert.equal(dark, expected === "dark", `${stored}/${systemDark}`);
    }
  }
});
