import type {
  Customer,
  DailyTotal,
  Expense,
  InventoryItem,
  LensSource,
  OrderItemRow,
  OrderStatus,
  PaymentRow,
  Rx,
  RxSource,
  ShopSettings,
} from "@/retail/types/domain";

/** Bump when the snapshot shape changes; older saved copies are then discarded. */
export const SNAPSHOT_VERSION = 1;

/**
 * An order as stored in the offline copy. The share token is left out on
 * purpose: it opens the public invoice PDF, which needs a connection anyway.
 */
export interface SnapshotOrder {
  id: string;
  order_no: number;
  order_date: string;
  delivery_date: string | null;
  status: OrderStatus;
  rx_source: RxSource;
  rx: Rx | null;
  prescribed_by: string | null;
  checked_by: string | null;
  lens_source: LensSource;
  lab_name: string | null;
  subtotal: number;
  discount: number;
  total: number;
  remarks: string | null;
  delivered_at: string | null;
  follow_up_sent_at: string | null;
  created_at: string;
  customer: Customer;
  items: OrderItemRow[];
  payments: PaymentRow[];
}

export interface SnapshotTruncation {
  orders: boolean;
  customers: boolean;
  items: boolean;
}

/** What each offline view receives: the saved data plus the shop's "today". */
export interface OfflineShop {
  snapshot: ShopSnapshot;
  today: string;
}

/** Everything the offline viewer shows, saved encrypted on the device. */
export interface ShopSnapshot {
  version: typeof SNAPSHOT_VERSION;
  savedAt: string;
  truncated: SnapshotTruncation;
  settings: ShopSettings;
  orders: SnapshotOrder[];
  customers: Customer[];
  items: InventoryItem[];
  expenses: Expense[];
  dailyTotals: DailyTotal[];
}
