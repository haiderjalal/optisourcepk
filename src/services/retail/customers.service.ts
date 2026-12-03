import { describePostgresError } from "@/services/shop/errors";
import { requireRetailUser } from "@/server/retail/dal";
import type {
  RetailCustomerRow,
  RetailCustomerStatementRow,
} from "@/types/retail-database";

const CUSTOMER_COLUMNS =
  "id, customer_name, shop_name, area, address, phone, phone_alt, ntn, strn, opening_balance, opening_balance_date, notes, deleted_at";

const STATEMENT_COLUMNS =
  "customer_id, entry_date, kind, entry_id, invoice_no, description, debit, credit, amount, running_balance";

export interface RetailCustomerBalance {
  invoiced: number;
  paid: number;
  adjustments: number;
  balance: number;
}

export interface RetailCustomerDetail {
  customer: RetailCustomerRow;
  balance: RetailCustomerBalance;
  statement: RetailCustomerStatementRow[];
}

/** One active retail customer with balance and statement, or null when not found. */
export async function getRetailCustomer(
  customerId: string,
): Promise<RetailCustomerDetail | null> {
  const { supabase } = await requireRetailUser();

  const { data: customer, error } = await supabase
    .from("customers")
    .select(CUSTOMER_COLUMNS)
    .eq("id", customerId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(describePostgresError(error, "load the customer"));
  if (!customer) return null;

  const [balanceResult, statementResult] = await Promise.all([
    supabase
      .from("customer_balances")
      .select("invoiced, paid, adjustments, balance")
      .eq("customer_id", customerId)
      .maybeSingle(),
    supabase
      .from("customer_statement")
      .select(STATEMENT_COLUMNS)
      .eq("customer_id", customerId)
      .order("entry_date", { ascending: true }),
  ]);
  if (balanceResult.error) {
    throw new Error(
      describePostgresError(balanceResult.error, "load the customer balance"),
    );
  }
  if (statementResult.error) {
    throw new Error(
      describePostgresError(
        statementResult.error,
        "load the customer statement",
      ),
    );
  }

  return {
    customer,
    balance: balanceResult.data ?? {
      invoiced: 0,
      paid: 0,
      adjustments: 0,
      balance: 0,
    },
    statement: statementResult.data ?? [],
  };
}
