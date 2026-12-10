import { describe, expect, it } from "vitest";

import { SHOP_LINKS } from "@/retail/constants/app";
import {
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

describe("retail WhatsApp messages", () => {
  it("ends the invoice message with the website and map links", () => {
    const message = invoiceMessage({
      ...context,
      total: 5000,
      paid: 2000,
      deliveryDate: null,
    });

    expect(message.split("\n").slice(-3)).toEqual([
      "",
      `Website: ${SHOP_LINKS.website}`,
      `Find us on the map: ${SHOP_LINKS.map}`,
    ]);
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

  it("ends the order-ready message with the website and map links", () => {
    const message = readyMessage({ ...context, balance: 0 });

    expect(message).toContain(`Website: ${SHOP_LINKS.website}`);
    expect(message.endsWith(`Find us on the map: ${SHOP_LINKS.map}`)).toBe(
      true,
    );
  });
});
