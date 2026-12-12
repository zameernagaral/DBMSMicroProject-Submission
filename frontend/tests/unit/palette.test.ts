import { describe, expect, test } from "vitest";
import { paletteOverrides } from "../../src/lib/palette";

describe("site settings palette", () => {
  test("accepts readable colors for known tokens and ignores unknown keys", () => {
    expect(
      paletteOverrides({ "--accent": "#663300", "--unknown": "#123456" }),
    ).toEqual({ "--accent": "#663300" });
  });

  test("drops low contrast and rejects values that are not hex colors", () => {
    expect(paletteOverrides({ "--ink": "#FFFFFF" })).toEqual({});
    expect(
      paletteOverrides({ "--accent": "url(https://example.test/image)" }),
    ).toEqual({});
  });
});
