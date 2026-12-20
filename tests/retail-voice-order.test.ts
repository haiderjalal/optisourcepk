import { describe, expect, it } from "vitest";

import {
  parseDeliveryPhrase,
  parseOrderSpeech,
} from "@/retail/features/orders/voice/parseOrderSpeech";

const TODAY = "2026-12-20";

/** Form path → value, for easy assertions. */
function filled(transcript: string, today = TODAY) {
  const { entries, notes } = parseOrderSpeech(transcript, today);
  return {
    values: Object.fromEntries(entries.map((e) => [e.path, e.value])),
    notes,
  };
}

describe("English dictation", () => {
  it("fills power, excess, addition, doctor, checker, delivery and lens from one sentence", () => {
    const { values, notes } = filled(
      "power minus 2.75 and minus 1.75, excess is 250, addition is plus 1, " +
        "prescribed by Dr Ahmed, checked by Ali, delivery date 25 December, lens stock",
    );

    expect(values).toMatchObject({
      "rx.r.sph": "-2.75",
      "rx.l.sph": "-1.75",
      "rx.r.cyl": "+2.50",
      "rx.l.cyl": "+2.50",
      "rx.r.add": "+1.00",
      "rx.l.add": "+1.00",
      prescribed_by: "Dr Ahmed",
      checked_by: "Ali",
      delivery_date: "2026-12-25",
      lens_source: "stock",
    });
    expect(notes).toEqual([]);
  });

  it("reads spoken numbers as well as digits", () => {
    const { values } = filled(
      "power minus two point seven five and minus one point seven five",
    );
    expect(values["rx.r.sph"]).toBe("-2.75");
    expect(values["rx.l.sph"]).toBe("-1.75");
  });

  it("reads spoken compound numbers", () => {
    const { values } = filled("axis one hundred eighty");
    expect(values["rx.r.axis"]).toBe("180");
  });

  it("takes the eye named before each value", () => {
    const { values } = filled(
      "right power minus 2 cylinder minus 1 axis 90 left power minus 3 cylinder minus 0.5 axis 80 both addition plus 2",
    );
    expect(values).toMatchObject({
      "rx.r.sph": "-2.00",
      "rx.r.cyl": "-1.00",
      "rx.r.axis": "90",
      "rx.l.sph": "-3.00",
      "rx.l.cyl": "-0.50",
      "rx.l.axis": "80",
      "rx.r.add": "+2.00",
      "rx.l.add": "+2.00",
    });
  });

  it("fills a single unnamed value into both eyes", () => {
    const { values } = filled("excess 1.25");
    expect(values["rx.r.cyl"]).toBe("+1.25");
    expect(values["rx.l.cyl"]).toBe("+1.25");
  });

  it("fills the frame, its price, and the lens description", () => {
    const { values } = filled("frame Ray Ban 4500 lens single vision 2000");
    expect(values["items.0.description"]).toBe("Ray Ban");
    expect(values["items.0.price"]).toBe("4500");
    expect(values["items.1.description"]).toBe("Single Vision");
    expect(values["items.1.price"]).toBe("2000");
  });

  it("reads customer name, phone and address", () => {
    const { values } = filled(
      "name Usman Khan phone 0300 1234567 address Gulberg Lahore",
    );
    expect(values).toMatchObject({
      name: "Usman Khan",
      phone: "03001234567",
      address: "Gulberg Lahore",
    });
  });

  it("reads a phone said digit by digit", () => {
    const { values } = filled(
      "phone zero three zero zero one two three four five six seven",
    );
    expect(values.phone).toBe("03001234567");
  });

  it("reports values that are out of range instead of filling them", () => {
    const { values, notes } = filled("power minus 45");
    expect(values["rx.r.sph"]).toBeUndefined();
    expect(notes.join(" ")).toMatch(/out of range/);
  });

  it("reads lab lenses and advance", () => {
    const { values } = filled("lens lab advance 3000");
    expect(values.lens_source).toBe("lab");
    expect(values.advance).toBe("3000");
  });
});

describe("Urdu dictation", () => {
  it("reads Urdu script power and decimals", () => {
    const { values } = filled(
      "پاور منفی دو اعشاریہ سات پانچ اور منفی ایک اعشاریہ سات پانچ",
    );
    expect(values["rx.r.sph"]).toBe("-2.75");
    expect(values["rx.l.sph"]).toBe("-1.75");
  });

  it("reads Urdu digits", () => {
    const { values } = filled("فون ۰۳۰۰ ۱۲۳۴۵۶۷");
    expect(values.phone).toBe("03001234567");
  });

  it("reads Roman Urdu sentences", () => {
    const { values } = filled(
      "power minus do point seven five aur minus ek point seven five cyl teen point do five",
    );
    expect(values["rx.r.sph"]).toBe("-2.75");
    expect(values["rx.l.sph"]).toBe("-1.75");
    expect(values["rx.r.cyl"]).toBe("+3.25");
  });

  it("reads the Urdu words for right and left, and the doctor", () => {
    const { values } = filled("دائیں پاور منفی دو ڈاکٹر احمد");
    expect(values["rx.r.sph"]).toBe("-2.00");
    expect(values.prescribed_by).toBe("احمد");
  });
});

describe("delivery dates", () => {
  it.each([
    [["tomorrow"], "2026-12-21"],
    [["3", "days"], "2026-12-23"],
    [["one", "week"], "2026-12-27"],
    [["today"], "2026-12-20"],
    [["25", "december"], "2026-12-25"],
    [["december", "25", "2027"], "2027-12-25"],
    [["5", "january"], "2027-01-05"],
  ])("%j → %s", (words, iso) => {
    expect(parseDeliveryPhrase(words, TODAY)).toBe(iso);
  });

  it("reports a delivery it cannot read", () => {
    const { values, notes } = filled("delivery sometime soon");
    expect(values.delivery_date).toBeUndefined();
    expect(notes.join(" ")).toMatch(/not understood/);
  });
});

describe("empty input", () => {
  it("asks for another try when nothing is recognised", () => {
    const { entries, notes } = parseOrderSpeech("hello there", TODAY);
    expect(entries).toEqual([]);
    expect(notes[0]).toMatch(/Nothing was recognised/);
  });
});