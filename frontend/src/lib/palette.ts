export const defaultPalette = {
  "--bg": "#F6F3EB",
  "--surface": "#FFFDF7",
  "--ink": "#202920",
  "--muted": "#515B50",
  "--line": "#697267",
  "--accent": "#9C3C22",
} as const;

type Token = keyof typeof defaultPalette;

function luminance(hex: string) {
  const rgb = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Future site_settings responses can pass their palette through this boundary.
export function paletteOverrides(
  settings: unknown,
): Partial<Record<Token, string>> {
  if (!settings || typeof settings !== "object") return {};
  const values = settings as Record<string, unknown>;
  const overrides: Partial<Record<Token, string>> = {};
  for (const token of Object.keys(defaultPalette) as Token[]) {
    const value = values[token];
    if (typeof value === "string" && /^#[\da-f]{6}$/i.test(value))
      overrides[token] = value;
  }
  const palette = { ...defaultPalette, ...overrides };
  const valid = [palette["--bg"], palette["--surface"]].every(
    (background) =>
      ["--ink", "--muted", "--accent"].every(
        (token) => contrast(palette[token as Token], background) >= 4.5,
      ) && contrast(palette["--line"], background) >= 3,
  );
  return valid ? overrides : {};
}
