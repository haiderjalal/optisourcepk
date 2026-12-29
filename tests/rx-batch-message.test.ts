import { describe, expect, it } from "vitest";

import { rxBatchMessage, type RxMessageJob } from "@/features/shop/rx/whatsapp";

function job(
  rxNo: number,
  patientName: string,
  opticianName: string | null = null,
): RxMessageJob {
  return {
    order: {
      rxNo,
      patientName,
      opticianName,
      labOrderNo: null,
      lensType: "single vision",
      frameMaterial: null,
      frameType: null,
      shopName: "Vision Care",
      invoiceNo: null,
      amount: null,
    },
    lines: [
      {
        eye: "R",
        sph: -1.25,
        cyl: null,
        ax: null,
        add_power: null,
        product_name: "1.60 Blue Cut",
        rx_dia: null,
        rx_base: null,
        rx_fitting_height: null,
        rx_prism: null,
        rx_ipd: null,
      },
    ],
  };
}

describe("rxBatchMessage", () => {
  it("lists every saved order under its own RX number and patient", () => {
    const text = rxBatchMessage([job(6, "Ali Raza"), job(12, "Sara Khan")]);

    expect(text.startsWith("2 RX orders")).toBe(true);
    expect(text).toContain("*1. RX-0006*");
    expect(text).toContain("Patient: Ali Raza");
    expect(text).toContain("*2. RX-0012*");
    expect(text).toContain("Patient: Sara Khan");
  });

  it("numbers a single saved order 1", () => {
    const text = rxBatchMessage([job(6, "Ali Raza")]);

    expect(text.startsWith("1 RX order")).toBe(true);
    expect(text).toContain("*1. RX-0006*");
  });

  it("leaves the optician out unless asked for", () => {
    const jobs = [job(6, "Ali Raza", "Dr Imran")];

    expect(rxBatchMessage(jobs)).not.toContain("Dr Imran");
    expect(rxBatchMessage(jobs, { includeOptician: true })).toContain(
      "Optician: Dr Imran",
    );
  });

  it("returns an empty message for an empty batch", () => {
    expect(rxBatchMessage([])).toBe("");
  });
});
