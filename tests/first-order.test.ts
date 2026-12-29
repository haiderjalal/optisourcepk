import { describe, expect, it } from "vitest";

import { buildFirstOrderEmail } from "@/services/first-order.service";
import { firstOrderSchema, type FirstOrderPayload } from "@/lib/validations/first-order";

const valid: FirstOrderPayload = {
  name: "Ayesha Malik",
  address: "House 12, Street 4, F-7/2, Islamabad",
  whatsapp: "0300 1234567",
  prescription: "R: -1.25 -0.50 x 90  PD 62\nL: -1.00 -0.75 x 85  PD 62",
  company: "",
};

describe("first-order validation", () => {
  it("accepts a complete request", () => {
    expect(firstOrderSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a short name, a short address and an empty prescription", () => {
    const result = firstOrderSchema.safeParse({
      ...valid,
      name: "A",
      address: "Hi",
      prescription: "",
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const fields = Object.keys(result.error.flatten().fieldErrors);
    expect(fields).toEqual(expect.arrayContaining(["name", "address", "prescription"]));
  });

  it("rejects a WhatsApp number that is not a Pakistani number", () => {
    const result = firstOrderSchema.safeParse({ ...valid, whatsapp: "12345" });

    expect(result.success).toBe(false);
  });

  it("trims spaces around the fields", () => {
    const result = firstOrderSchema.safeParse({ ...valid, name: "  Ayesha Malik  " });

    expect(result.success && result.data.name).toBe("Ayesha Malik");
  });
});

describe("first-order email", () => {
  it("escapes everything a visitor typed", () => {
    const { html } = buildFirstOrderEmail(
      { ...valid, name: "<script>alert(1)</script>", address: "<b>x</b> & y" },
      "OSP-FO-TEST0001",
    );

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt; &amp; y");
  });

  it("keeps the prescription's line breaks", () => {
    const { html } = buildFirstOrderEmail(valid, "OSP-FO-TEST0002");

    expect(html).toContain("R: -1.25 -0.50 x 90  PD 62<br>L: -1.00 -0.75 x 85  PD 62");
  });

  it("puts the reference in the subject and the body", () => {
    const { subject, html } = buildFirstOrderEmail(valid, "OSP-FO-TEST0003");

    expect(subject).toContain("OSP-FO-TEST0003");
    expect(subject).toContain("Ayesha Malik");
    expect(html).toContain("OSP-FO-TEST0003");
  });

  it("strips line breaks from the subject so a name cannot add headers", () => {
    const { subject } = buildFirstOrderEmail(
      { ...valid, name: "Ayesha\r\nBcc: someone@example.com" },
      "OSP-FO-TEST0004",
    );

    expect(subject).not.toMatch(/[\r\n]/);
  });
});
