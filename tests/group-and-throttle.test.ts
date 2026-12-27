import { describe, expect, it } from "vitest";

import { groupBy } from "@/lib/group-by";
import { rateLimitedResponse } from "@/lib/rateLimit";

describe("groupBy", () => {
  it("collects items under their key, keeping their order", () => {
    const lines = [
      { id: 1, order: "a" },
      { id: 2, order: "b" },
      { id: 3, order: "a" },
    ];
    const grouped = groupBy(lines, (line) => line.order);

    expect(grouped.get("a")?.map((line) => line.id)).toEqual([1, 3]);
    expect(grouped.get("b")?.map((line) => line.id)).toEqual([2]);
    expect(grouped.get("missing")).toBeUndefined();
  });

  it("returns an empty map for no items", () => {
    expect(groupBy([], () => "x").size).toBe(0);
  });
});

describe("rateLimitedResponse", () => {
  it("allows calls up to the limit, then answers 429 with Retry-After", async () => {
    const key = `test-throttle-${Math.random()}`;
    const options = { limit: 2, windowMs: 60_000 };

    expect(rateLimitedResponse(key, options)).toBeNull();
    expect(rateLimitedResponse(key, options)).toBeNull();

    const blocked = rateLimitedResponse(key, options);
    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});
