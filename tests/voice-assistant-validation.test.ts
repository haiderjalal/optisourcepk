import { describe, expect, it } from "vitest";

import {
  voiceFieldErrors,
  voiceSubmissionSchema,
  voiceTokenRequestSchema,
} from "@/lib/validations/voice-assistant";

const firstOrder = {
  kind: "first-order",
  fields: {
    name: "Ayesha Malik",
    address: "House 12, Street 4, F-7/2, Islamabad",
    whatsapp: "0300 1234567",
    prescription: "R: -1.25 -0.50 x 90  PD 62",
  },
} as const;

const trade = {
  kind: "trade-inquiry",
  fields: {
    contactName: "Ayesha Malik",
    businessName: "Vision Care Associates",
    email: "ayesha@example.pk",
    phone: "0300 1234567",
    city: "Islamabad",
    businessType: "practice",
    notes: "",
  },
} as const;

describe("voiceSubmissionSchema", () => {
  it("accepts a complete first-order request", () => {
    expect(voiceSubmissionSchema.safeParse(firstOrder).success).toBe(true);
  });

  it("accepts a complete trade inquiry", () => {
    expect(voiceSubmissionSchema.safeParse(trade).success).toBe(true);
  });

  it("names the missing WhatsApp number, so the agent can ask for it again", () => {
    const result = voiceSubmissionSchema.safeParse({
      kind: "first-order",
      fields: { ...firstOrder.fields, whatsapp: undefined },
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(voiceFieldErrors(result.error))).toEqual(["whatsapp"]);
  });

  it("rejects an email address that cannot be reached", () => {
    const result = voiceSubmissionSchema.safeParse({
      kind: "trade-inquiry",
      fields: { ...trade.fields, email: "ayesha at example" },
    });

    expect(result.success).toBe(false);
  });

  it("rejects a business type outside the form's list", () => {
    const result = voiceSubmissionSchema.safeParse({
      kind: "trade-inquiry",
      fields: { ...trade.fields, businessType: "pharmacy" },
    });

    expect(result.success).toBe(false);
  });

  it("rejects an unknown form kind", () => {
    const result = voiceSubmissionSchema.safeParse({
      ...firstOrder,
      kind: "checkout",
    });

    expect(result.success).toBe(false);
  });
});

describe("voiceTokenRequestSchema", () => {
  it("accepts the two forms the assistant supports", () => {
    expect(
      voiceTokenRequestSchema.safeParse({ form: "first-order" }).success,
    ).toBe(true);
    expect(
      voiceTokenRequestSchema.safeParse({ form: "trade-inquiry" }).success,
    ).toBe(true);
  });

  it("rejects any other form, so a visitor cannot pick an arbitrary agent task", () => {
    expect(voiceTokenRequestSchema.safeParse({ form: "admin" }).success).toBe(
      false,
    );
    expect(voiceTokenRequestSchema.safeParse({}).success).toBe(false);
  });
});
