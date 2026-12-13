import { SHOP_LINKS } from "@/retail/constants/app";
import { formatDate, formatMoney } from "@/retail/lib/format";

interface MessageContext {
  shopName: string;
  shopPhone: string | null;
  currency: string;
  customerName: string;
  orderNo: number;
}

/** The shop's website and Google Maps review link, closing each message after a blank line. */
const SHOP_LINK_LINES = [
  "",
  `Website: ${SHOP_LINKS.website}`,
  `Share your review on Google Maps here: ${SHOP_LINKS.review}`,
];

function compose(lines: (string | null)[]): string {
  return lines.filter((line) => line !== null).join("\n");
}

/** Sent when the order is saved, while the customer is still at the counter. */
export function invoiceMessage(
  ctx: MessageContext & {
    total: number;
    paid: number;
    deliveryDate: string | null;
  },
): string {
  const money = (n: number) => formatMoney(n, ctx.currency);
  const balance = Math.max(0, ctx.total - ctx.paid);
  return compose([
    `Dear ${ctx.customerName},`,
    `Thank you for your order at ${ctx.shopName}.`,
    "",
    `Order #${ctx.orderNo}`,
    `Total: ${money(ctx.total)}`,
    `Paid: ${money(ctx.paid)}`,
    balance > 0 ? `Balance: ${money(balance)}` : "Fully paid",
    ctx.deliveryDate
      ? `Expected delivery: ${formatDate(ctx.deliveryDate)}`
      : null,
    "",
    "Your feedback means a lot to us.",
    ...SHOP_LINK_LINES,
  ]);
}

/** Sent when the order is marked ready for pickup. No money: that is settled at the counter. */
export function readyMessage(ctx: MessageContext): string {
  return compose([
    "Dear Customer,",
    "",
    `Your glasses are ready! (Order #${ctx.orderNo})`,
    `You can pick them up from ${ctx.shopName} at your convenience.`,
    ctx.shopPhone ? `Call us: ${ctx.shopPhone}` : null,
    "",
    `Thank you for choosing ${ctx.shopName}. We look forward to seeing you!`,
    ...SHOP_LINK_LINES,
  ]);
}

/** Sent after delivery to check that the new glasses are comfortable. */
export function followUpMessage(ctx: MessageContext): string {
  return compose([
    "Dear Customer,",
    "",
    `We hope your new glasses from ${ctx.shopName} (Order #${ctx.orderNo}) are fine and comfortable.`,
    "If you have any issues, such as the frame feeling loose or tight, or any discomfort, please do contact us or visit the shop. We will be happy to help.",
    ctx.shopPhone ? `Call us: ${ctx.shopPhone}` : null,
    "",
    "Your eyes and your comfort matter to us.",
    ...SHOP_LINK_LINES,
  ]);
}
