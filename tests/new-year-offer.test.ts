import { describe, expect, it } from "vitest";

import {
  NEW_YEAR_OFFER_STORAGE_KEY,
  hasSeenNewYearOffer,
  isNewYearOfferActive,
  markNewYearOfferSeen,
} from "@/features/first-order/new-year-offer";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  } as unknown as Storage;
}

describe("isNewYearOfferActive", () => {
  it("is active on New Year's Eve in Karachi", () => {
    expect(isNewYearOfferActive(new Date("2026-12-31T18:00:00+05:00"))).toBe(true);
  });

  it("ends at the first instant of the new year in Karachi", () => {
    expect(isNewYearOfferActive(new Date("2026-12-31T23:59:59+05:00"))).toBe(true);
    expect(isNewYearOfferActive(new Date("2027-01-01T00:00:00+05:00"))).toBe(false);
  });
});

describe("the once-per-session record", () => {
  it("is unseen until it is marked, then seen", () => {
    const storage = memoryStorage();

    expect(hasSeenNewYearOffer(storage)).toBe(false);
    markNewYearOfferSeen(storage);
    expect(hasSeenNewYearOffer(storage)).toBe(true);
    expect(storage.getItem(NEW_YEAR_OFFER_STORAGE_KEY)).toBe("1");
  });

  it("treats blocked storage as unseen rather than throwing", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };

    expect(hasSeenNewYearOffer(blocked)).toBe(false);
    expect(() => markNewYearOfferSeen(blocked)).not.toThrow();
  });
});
