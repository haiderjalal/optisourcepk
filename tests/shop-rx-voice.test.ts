import { describe, expect, it } from "vitest";

import {
  lensTypeFrom,
  matchCustomer,
  rxVoiceFill,
  type VoiceCustomer,
} from "@/features/shop/rx/voiceFill";

const TODAY = "2026-12-20";
const CUSTOMERS: VoiceCustomer[] = [
  { id: "a", shop_name: "Al Noor Optics", customer_name: "Tariq" },
  { id: "b", shop_name: "City Vision", customer_name: "Bilal" },
];

describe("shop RX voice fill", () => {
  it("fills the eyes, fitting, lens, price and quantity from one sentence", () => {
    const { fill, notes } = rxVoiceFill(
      "patient Usman Khan, power minus 2.75 and minus 1.75, excess 250, addition plus 1, " +
        "dia 70, IPD 64, height 16, lens progressive Essilor 1.67, coating blue cut, " +
        "quantity 1, discount 5, lens price 2500",
      TODAY,
      CUSTOMERS,
    );

    expect(fill.patient).toBe("Usman Khan");
    expect(fill.eyes.R).toMatchObject({
      sph: "-2.75",
      cyl: "2.50",
      add: "1.00",
      dia: "70",
      ipd: "64",
      fittingHeight: "16",
    });
    expect(fill.eyes.L).toMatchObject({
      sph: "-1.75",
      cyl: "2.50",
      add: "1.00",
      dia: "70",
      ipd: "64",
      fittingHeight: "16",
    });
    expect(fill.lensDescription).toBe("Progressive Essilor 1.67");
    expect(fill.lensType).toBe("prog");
    expect(fill.coating).toBe("Blue Cut");
    expect(fill.quantity).toBe("1");
    expect(fill.discount).toBe("5");
    expect(fill.rate).toBe("2500");
    expect(notes).toEqual([]);
  });

  it("never writes a leading plus, because the number inputs reject it", () => {
    const { fill } = rxVoiceFill(
      "addition plus 1.5 excess plus 2.25",
      TODAY,
      CUSTOMERS,
    );
    expect(fill.eyes.R?.add).toBe("1.50");
    expect(fill.eyes.R?.cyl).toBe("2.25");
    const all = JSON.stringify(fill);
    expect(all).not.toContain('"+');
  });

  it("sets the right eye alone when only that eye is named", () => {
    const { fill } = rxVoiceFill(
      "right sphere minus 3 and left sphere minus 4",
      TODAY,
      CUSTOMERS,
    );
    expect(fill.eyes.R?.sph).toBe("-3.00");
    expect(fill.eyes.L?.sph).toBe("-4.00");
  });

  it("matches the bill-to customer by shop name", () => {
    expect(rxVoiceFill("bill Al Noor", TODAY, CUSTOMERS).fill.customerId).toBe(
      "a",
    );
    expect(
      rxVoiceFill("shop City Vision", TODAY, CUSTOMERS).fill.customerId,
    ).toBe("b");
  });

  it("does not pick a customer when two match equally, and says so", () => {
    const shared: VoiceCustomer[] = [
      { id: "x", shop_name: "Zahra Optics", customer_name: "Asad" },
      { id: "y", shop_name: "Zahra Vision", customer_name: "Nabeel" },
    ];
    const { fill, notes } = rxVoiceFill("bill Zahra", TODAY, shared);
    expect(fill.customerId).toBeUndefined();
    expect(notes.join(" ")).toMatch(/No customer matched/);
  });

  it("reads optician and notes, and notes what the RX form cannot take", () => {
    const { fill, notes } = rxVoiceFill(
      "optician Ali, notes call the customer first, delivery 3 days, advance 2000, prescribed by Dr Ahmed",
      TODAY,
      CUSTOMERS,
    );
    expect(fill.optician).toBe("Ali");
    expect(fill.notes).toBe("Call customer first");
    expect(notes.join(" ")).toMatch(/Delivery date is not on RX orders/);
    expect(notes.join(" ")).toMatch(/Advance is not on RX orders/);
    expect(notes.join(" ")).toMatch(/Prescribed by is not on RX orders/);
  });

  it("reads the lens type word and its abbreviations", () => {
    expect(rxVoiceFill("lens type KRY", TODAY, CUSTOMERS).fill.lensType).toBe(
      "kry",
    );
    expect(
      rxVoiceFill("type single vision", TODAY, CUSTOMERS).fill.lensType,
    ).toBe("sv");
    expect(rxVoiceFill("type bifocal", TODAY, CUSTOMERS).fill.lensType).toBe(
      "dbf",
    );
  });

  it("reports a value it cannot place instead of dropping it", () => {
    const { notes } = rxVoiceFill("power minus 45", TODAY, CUSTOMERS);
    expect(notes.join(" ")).toMatch(/out of range/);
  });
});

describe("customer matching", () => {
  it("ignores short words and needs at least one real match", () => {
    expect(matchCustomer("of the", CUSTOMERS)).toBeUndefined();
    expect(matchCustomer("", CUSTOMERS)).toBeUndefined();
  });
});

describe("lens type words", () => {
  it.each([
    ["Kryptok 1.67", "kry"],
    ["bifocal", "dbf"],
    ["Progressive Essilor", "prog"],
    ["single vision", "sv"],
    ["Essilor 1.67", undefined],
  ])("%s → %s", (text, expected) => {
    expect(lensTypeFrom(text)).toBe(expected);
  });
});
