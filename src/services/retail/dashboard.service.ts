import { todayInKarachi } from "@/lib/format";
import { describePostgresError } from "@/services/shop/errors";
import { requireRetailUser } from "@/server/retail/dal";
import type {
  RetailCustomerBalanceRow,
  RetailOrderStatus,
} from "@/types/retail-database";

const RECENT_ORDERS = 6;
const OWING_CUSTOMERS = 6;

export interface RetailOrderSummary {
  id: string;
  order_no: number;
  invoice_no: number | null;
  status: RetailOrderStatus;
  bill_to_name: string | null;
  bill_to_shop: string | null;
  issued_at: string | null;
  voided_at: string | null;
  created_at: string;
  amount_incl_tax: number | null;
}

export interface RetailDashboard {
  salesToday: number;
  invoicesToday: number;
  cashToday: number;
  owedTotal: number;
  customersOwing: number;
  lowStockCount: number;
  recentOrders: RetailOrderSummary[];
  owingCustomers: RetailCustomerBalanceRow[];
}

/** Midnight in Karachi as an absolute time, so "today" matches the shop's day. */
function startOfTodayInKarachi(): string {
  return `${todayInKarachi()}T00:00:00+05:00`;
}

/** Today's figures and the lists the dashboard shows, read in parallel. */
export async function getRetailDashboard(): Promise<RetailDashboard> {
  const { supabase } = await requireRetailUser();
  const today = todayInKarachi();

  const [recent, issuedToday, paymentsToday, owing, lowStock] =
    await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, order_no, invoice_no, status, bill_to_name, bill_to_shop, issued_at, voided_at, created_at, amount_incl_tax",
        )
        .order("created_at", { ascending: false })
        .limit(RECENT_ORDERS),
      supabase
        .from("orders")
        .select("amount_incl_tax")
        .gte("issued_at", startOfTodayInKarachi())
        .is("voided_at", null),
      supabase
        .from("ledger_entries")
        .select("amount")
        .eq("entry_date", today)
        .eq("entry_type", "payment"),
      supabase
        .from("customer_balances")
        .select("*")
        .gt("balance", 0)
        .order("balance", { ascending: false }),
      supabase
        .from("low_stock")
        .select("bin_id", { count: "exact", head: true }),
    ]);

  const failure = [recent, issuedToday, paymentsToday, owing, lowStock].find(
    (result) => result.error,
  );
  if (failure?.error) {
    throw new Error(
      describePostgresError(failure.error, "load the retail dashboard"),
    );
  }

  const owingRows = owing.data ?? [];
  return {
    salesToday: sum(
      (issuedToday.data ?? []).map((row) => row.amount_incl_tax ?? 0),
    ),
    invoicesToday: issuedToday.data?.length ?? 0,
    // Payments are stored as negative ledger amounts; the dashboard shows them as money in.
    cashToday: -sum((paymentsToday.data ?? []).map((row) => row.amount)),
    owedTotal: sum(owingRows.map((row) => row.balance)),
    customersOwing: owingRows.length,
    lowStockCount: lowStock.count ?? 0,
    recentOrders: recent.data ?? [],
    owingCustomers: owingRows.slice(0, OWING_CUSTOMERS),
  };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
