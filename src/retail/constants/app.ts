import type { ItemCategory, OrderStatus, PaymentMethod } from "@/retail/types/domain";

export const ORDER_STATUS: Record<OrderStatus, { label: string; className: string }> = {
  pending: { label: "Booked", className: "bg-retail-status-pending/12 text-retail-status-pending" },
  at_lab: { label: "At lab", className: "bg-retail-status-lab/12 text-retail-status-lab" },
  ready: { label: "Ready", className: "bg-retail-status-ready/14 text-retail-status-ready" },
  delivered: { label: "Delivered", className: "bg-retail-status-done/12 text-retail-status-done" },
  cancelled: { label: "Cancelled", className: "bg-retail-muted text-retail-muted-foreground line-through" },
};

export const OPEN_STATUSES: OrderStatus[] = ["pending", "at_lab", "ready"];

export const ITEM_CATEGORIES: Record<ItemCategory, string> = {
  frame: "Frames",
  sunglasses: "Sunglasses",
  lens: "Lenses",
  contact_lens: "Contact lenses",
  accessory: "Accessories",
};

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  bank: "Bank",
  wallet: "Wallet",
};

// Suggestions only — staff can type any category.
export const EXPENSE_CATEGORIES = [
  "Lab bill",
  "Stock purchase",
  "Rent",
  "Salaries",
  "Electricity",
  "Tea & food",
  "Transport",
  "Repairs",
  "Other",
];

export const PAGE_SIZE = 30;

/** Sent at the end of every WhatsApp message that shares a customer's order. */
export const SHOP_LINKS = {
  website: "https://www.optisourcepk.com/",
  map: "https://maps.app.goo.gl/sQ5xRbBJwMxUy4es8",
} as const;
