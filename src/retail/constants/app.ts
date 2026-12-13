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

/**
 * Sent at the end of every WhatsApp message to a customer.
 *
 * `review` opens the shop on Google Maps, where the customer can write a review.
 * For a link that opens the review box directly, paste the "Ask for reviews"
 * link from the Google Business Profile here instead.
 */
export const SHOP_LINKS = {
  website: "https://www.optisourcepk.com/",
  review: "https://maps.app.goo.gl/sQ5xRbBJwMxUy4es8",
} as const;

/** A follow-up is offered this many days after delivery, and again after each one sent. */
export const FOLLOW_UP_EVERY_DAYS = 15;

/** Follow-ups stop being suggested this long after delivery (about six check-ins). */
export const FOLLOW_UP_FOR_DAYS = 90;
