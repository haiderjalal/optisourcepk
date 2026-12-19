import { describe, expect, it } from "vitest";

import { SHOP_LINKS } from "@/retail/constants/app";
import { followUpSchedule } from "@/retail/features/orders/followUp";
import {
  followUpMessage,
  invoiceMessage,
  readyMessage,
} from "@/retail/features/orders/whatsapp";

const context = {
  shopName: "OptiSource PK",
  shopPhone: "0300-1234567",
  currency: "Rs",
  customerName: "Ali",
  orderNo: 42,
};

const LINK_LINES = [
  "",
  `Website: ${SHOP_LINKS.website}`,
  `Please give us a review on Google Maps: ${SHOP_LINKS.review}`,
];

describe("retail WhatsApp messages", () => {
  it("ends the invoice message with the website and review links", () => {
    const message = invoiceMessage({
      ...context,
      total: 5000,
      paid: 2000,
      deliveryDate: null,
    });

    expect(message.split("\n").slice(-3)).toEqual(LINK_LINES);
    expect(message).not.toContain("Find us on the map");
  });

  it("does not include the invoice link", () => {
    const message = invoiceMessage({
      ...context,
      total: 5000,
      paid: 2000,
      deliveryDate: null,
    });

    expect(message).not.toMatch(/https?:\/\/\S*\/retail\/i\//);
    expect(message).not.toContain("Invoice:");
  });

  it("tells the customer the glasses are ready, with website and review", () => {
    const message = readyMessage({ ...context, balance: 500 });

    expect(message.startsWith("Dear Ali,")).toBe(true);
    expect(message).toContain("Your glasses are ready now");
    expect(message).toContain("at your convenience");
    expect(message).toContain("Balance due: Rs 500");
    expect(message.split("\n").slice(-3)).toEqual(LINK_LINES);
  });

  it("asks after delivery whether the glasses are comfortable", () => {
    const message = followUpMessage(context);

    expect(message.startsWith("Dear Ali,")).toBe(true);
    expect(message).toContain("comfortable");
    expect(message).toContain("loose or tight");
    expect(message).toContain("Call us: 0300-1234567");
    expect(message.split("\n").slice(-3)).toEqual(LINK_LINES);
  });

  it("leaves a blank line after each sentence of the follow-up", () => {
    const lines = followUpMessage(context).split("\n");
    const body = lines.slice(
      0,
      lines.indexOf("Your eyes and your comfort matter to us."),
    );

    body.forEach((line, i) => {
      if (line !== "" && i < body.length - 1) expect(body[i + 1]).toBe("");
    });
  });
});

describe("after-delivery follow-up schedule", () => {
  const delivered = "2026-01-01T10:00:00Z";
  const at = (days: number) =>
    new Date(new Date(delivered).getTime() + days * 86_400_000);

  it("is not due before 15 days", () => {
    const s = followUpSchedule(delivered, null, at(10));
    expect(s.due).toBe(false);
    expect(s.daysUntil).toBe(5);
  });

  it("is due 15 days after delivery", () => {
    expect(followUpSchedule(delivered, null, at(15)).due).toBe(true);
  });

  it("comes round again 15 days after the last one sent", () => {
    const sent = at(16).toISOString();
    expect(followUpSchedule(delivered, sent, at(20)).due).toBe(false);
    expect(followUpSchedule(delivered, sent, at(31)).due).toBe(true);
  });

  it("stops after 90 days", () => {
    const sent = at(80).toISOString();
    const s = followUpSchedule(delivered, sent, at(100));
    expect(s.due).toBe(false);
    expect(s.nextAt).toBeNull();
  });

  it("never applies to an undelivered order", () => {
    expect(followUpSchedule(null, null, at(30)).due).toBe(false);
  });
});