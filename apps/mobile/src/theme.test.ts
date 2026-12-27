import { it, expect } from "vitest";
import { light, dark } from "./theme";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
function contrast(a: string, b: string) {
  const [lo, hi] = [luminance(a), luminance(b)].sort((a, b) => a - b);
  return (hi + 0.05) / (lo + 0.05);
}
for (const [name, c] of Object.entries({ light, dark })) {
  it(name + " text, states and buttons retain contrast", () => {
    for (const bg of [c.bg, c.panel, c.input]) {
      for (const color of [
        c.text,
        c.muted,
        c.accent,
        c.success,
        c.pending,
        c.danger,
        c.info,
        c.star,
      ])
        expect(contrast(color, bg), color + " on " + bg).toBeGreaterThanOrEqual(
          4.5,
        );
    }
    for (const color of [c.text, c.accent, c.muted])
      expect(contrast(color, c.tint)).toBeGreaterThanOrEqual(4.5);
    for (const bg of [c.primary, c.pressed])
      expect(contrast(c.onPrimary, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.navText, c.nav)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.primary, c.nav)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.line, c.input)).toBeGreaterThanOrEqual(3);
  });
}

it("uses distinct navigation surfaces and visible light borders", () => {
  expect(light.nav).not.toBe(dark.nav);
  for (const bg of [light.panel, light.bg]) {
    expect(contrast(light.control, bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(light.edge, bg)).toBeGreaterThanOrEqual(1.9);
  }
});
