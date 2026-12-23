import { describe, expect, it } from "vitest";

import {
  cleanLensName,
  rxLensNameSchema,
} from "@/lib/validations/shop/rx-lens";

describe("RX lens description names", () => {
  it("collapses spaces and trims the ends", () => {
    expect(cleanLensName("  Essilor   1.67  Blue Cut ")).toBe(
      "Essilor 1.67 Blue Cut",
    );
  });

  it("accepts a normal description and returns it cleaned", () => {
    const parsed = rxLensNameSchema.safeParse({
      id: "abc",
      name: " Zeiss  Single Vision ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.name).toBe("Zeiss Single Vision");
  });

  it("refuses a name that is too short once cleaned", () => {
    const parsed = rxLensNameSchema.safeParse({ id: "abc", name: "   x  " });
    expect(parsed.success).toBe(false);
  });

  it("refuses a name over 120 characters", () => {
    const parsed = rxLensNameSchema.safeParse({
      id: "abc",
      name: "a".repeat(121),
    });
    expect(parsed.success).toBe(false);
  });

  it("refuses a missing record id", () => {
    const parsed = rxLensNameSchema.safeParse({ id: "", name: "Essilor" });
    expect(parsed.success).toBe(false);
  });
});
