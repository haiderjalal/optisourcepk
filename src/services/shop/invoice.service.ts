import "server-only";

import { requireUser } from "@/server/shop/dal";
import { logger } from "@/lib/logger";
import { chunk } from "@/lib/utils";
import type {
  IssueInvoicePayload,
  OrderPayload,
  RxInvoiceLensesPayload,
} from "@/lib/validations/shop/invoice";
import type { Customer, Order, OrderLine } from "@/types/database";
import { groupBy } from "@/lib/group-by";
import { describePostgresError } from "./errors";
import { selectAllPages } from "./paging";
import { resolveRxProducts, rxProductId } from "./product.service";

/**
 * Orders and invoices.
 *
 * An invoice is an order that has been issued — same row, same lines. Issuing
 * is the one operation that must be atomic (stock, numbering, totals and the
 * ledger all move together), so it lives in the `issue_invoice` function and
 * this layer only calls it and translates what comes back.
 */

export interface OrderWithLines extends Order {
  lines: OrderLine[];
  customer: Customer | null;
}

/**
 * The RX job card fields — sent only for an RX order. A stock order sends
 * none of them, so it saves even on a database that has not had the RX
 * migrations yet.
 */
function rxCard(payload: OrderPayload) {
  if (!payload.isRx) return {};
  return {
    patient_name: optional(payload.patientName),
    lab_order_no: optional(payload.labOrderNo),
    rx_lens_type: payload.rxLensType ? payload.rxLensType : null,
    rx_tint_reason: optional(payload.rxTintReason),
    rx_coating: optional(payload.rxCoating),
    frame_material: payload.frameMaterial ? payload.frameMaterial : null,
    frame_type: payload.frameType ? payload.frameType : null,
  };
}

/** Blank from a form means "not given", not "set to empty". */
function optional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function createOrder(payload: OrderPayload): Promise<Order> {
  const { supabase } = await requireUser();

  const { data: order, error } = await supabase
    .from("orders")
    .insert({
      bill_to_customer_id: payload.customerId,
      external_order_ref: optional(payload.externalOrderRef),
      priority: payload.priority,
      ...rxCard(payload),
      ...(payload.isRx ? { is_rx: true } : {}),
      is_daily:
        !payload.isRx &&
        payload.lines.every((line) => line.stockSource === "daily"),
      order_by_name: optional(payload.orderByName),
      deliver_to_name: optional(payload.deliverToName),
      deliver_to_address: optional(payload.deliverToAddress),
      deliver_to_area: optional(payload.deliverToArea),
      deliver_to_phone: optional(payload.deliverToPhone),
      courier_name: optional(payload.courierName),
      tracking_no: optional(payload.trackingNo),
      notes: optional(payload.notes),
    })
    .select()
    .single();

  if (error) throw new Error(describePostgresError(error, "save the order"));

  try {
    await replaceLines(order.id, payload);
  } catch (lineError) {
    // The header is useless without its lines, and PostgREST gives us no
    // transaction across two calls — so undo it rather than leave a husk.
    await supabase.from("orders").delete().eq("id", order.id);
    throw lineError;
  }

  logger.info("Order created", {
    orderId: order.id,
    lines: payload.lines.length,
  });
  return order;
}

export async function updateOrder(
  id: string,
  payload: OrderPayload,
): Promise<Order> {
  const { supabase } = await requireUser();

  // A combined RX invoice's lens lines would be rewritten as normal lines here,
  // losing their lab status. Its stock items are changed on its own form.
  const { data: existing, error: existingError } = await supabase
    .from("orders")
    .select("combines_rx")
    .eq("id", id)
    .maybeSingle();
  if (existingError) {
    throw new Error(describePostgresError(existingError, "load the order"));
  }
  if (existing?.combines_rx) {
    throw new Error(
      "A combined RX invoice is changed from its own page, not from this form.",
    );
  }

  const { data: order, error } = await supabase
    .from("orders")
    .update({
      bill_to_customer_id: payload.customerId,
      external_order_ref: optional(payload.externalOrderRef),
      priority: payload.priority,
      is_daily:
        !payload.isRx &&
        payload.lines.every((line) => line.stockSource === "daily"),
      ...rxCard(payload),
      order_by_name: optional(payload.orderByName),
      deliver_to_name: optional(payload.deliverToName),
      deliver_to_address: optional(payload.deliverToAddress),
      deliver_to_area: optional(payload.deliverToArea),
      deliver_to_phone: optional(payload.deliverToPhone),
      courier_name: optional(payload.courierName),
      tracking_no: optional(payload.trackingNo),
      notes: optional(payload.notes),
    })
    .eq("id", id)
    .select()
    .single();

  // The freeze trigger refuses this once the invoice is issued, and says so.
  if (error) throw new Error(describePostgresError(error, "save the order"));

  await replaceLines(id, payload);

  logger.info("Order updated", { orderId: id });
  return order;
}

/**
 * Replace every line on an order.
 *
 * Simpler than diffing, and safe because an issued order's lines are frozen by
 * the database — so this can only ever run on a draft.
 */
async function replaceLines(
  orderId: string,
  payload: OrderPayload,
): Promise<void> {
  const { supabase } = await requireUser();

  // Lines are replaced wholesale, so an RX lens already back from the lab
  // would lose its "received" mark on every edit. Carry it over by position.
  const { data: previous, error: readError } = payload.isRx
    ? await supabase
        .from("order_lines")
        .select("product_id, sph, cyl, add_power, eye, rx_status, received_at")
        .eq("order_id", orderId)
    : { data: [], error: null };

  if (readError) {
    throw new Error(describePostgresError(readError, "update the lines"));
  }

  const positionOf = (l: {
    product_id: string;
    sph: number | null;
    cyl: number | null;
    add_power: number | null;
    eye: string | null;
  }) => [l.product_id, l.sph, l.cyl, l.add_power, l.eye].join("|");

  const received = new Map<string, string[]>();
  for (const line of previous ?? []) {
    if (line.rx_status !== "received" || !line.received_at) continue;
    const list = received.get(positionOf(line)) ?? [];
    list.push(line.received_at);
    received.set(positionOf(line), list);
  }

  // Typed RX product names become products first, before any line is touched.
  const typed = payload.lines
    .filter((line) => !line.productId && line.productName)
    .map((line) => line.productName ?? "");
  const typedIds = await resolveRxProducts(typed);
  const productIdOf = (line: OrderPayload["lines"][number]) =>
    line.productId ??
    (line.productName ? rxProductId(typedIds, line.productName) : undefined);

  const { error: clearError } = await supabase
    .from("order_lines")
    .delete()
    .eq("order_id", orderId);

  if (clearError) {
    throw new Error(describePostgresError(clearError, "update the lines"));
  }

  // Snapshot the product name at this moment: a later rename must not rewrite
  // an order that has already been printed or sent.
  const productIds = [
    ...new Set(payload.lines.map(productIdOf).filter((id) => id !== undefined)),
  ];
  const { data: products, error: productError } = await supabase
    .from("products")
    .select("id, name, unit, category, tracks_power, is_rx")
    .in("id", productIds);

  if (productError) {
    throw new Error(describePostgresError(productError, "read the products"));
  }

  const byId = new Map((products ?? []).map((p) => [p.id, p]));

  const rows = payload.lines.map((line, index) => {
    const productId = productIdOf(line);
    const product = productId ? byId.get(productId) : undefined;
    if (!product) {
      throw new Error("One of those products no longer exists.");
    }
    refuseDailyService(line, product);
    // A lens always has an SPH, and every lens bin is held at one, so a blank
    // SPH is plano (0.00) — otherwise the line matches no stock.
    // On an RX order, an RX product is a lab job; any other product is a stock
    // item for the same patient, from normal stock or the daily register.
    const rx = payload.isRx && product.is_rx;
    const sph = line.sph ?? (product.tracks_power || rx ? 0 : null);
    // Zero cylinder or addition means none: stored as NULL so it prints
    // blank, and so it matches a stock bin received the same way.
    const cyl = line.cyl === 0 ? null : line.cyl;
    const addPower = line.addPower === 0 ? null : line.addPower;
    const eye = line.eye === "" || !line.eye ? null : line.eye;
    const receivedAt = rx
      ? (received
          .get(
            positionOf({
              product_id: product.id,
              sph,
              cyl,
              add_power: addPower,
              eye,
            }),
          )
          ?.shift() ?? null)
      : null;

    return {
      order_id: orderId,
      line_no: index + 1,
      // A lens on an RX order takes the patient's name as its reference, so it
      // prints on the invoice against each lens. A stock item on the same order
      // is not a lens and keeps only its own reference, not the RX patient's.
      order_ref:
        optional(line.orderRef) ??
        optional(payload.externalOrderRef) ??
        (rx ? optional(payload.patientName) : null),
      // Only written when given, so a stock order with no patient still saves
      // on a database that has not had this column yet.
      ...(line.patientName ? { patient_name: line.patientName } : {}),
      // A lab job is made for the order, so it is never taken from stock.
      stock_source: rx ? "normal" : line.stockSource,
      product_id: product.id,
      product_name: product.name,
      unit: product.unit,
      eye,
      sph,
      cyl,
      // CYL 0 is stored as none, and an axis means nothing without a
      // cylinder — the database refuses the pair — so it goes with it.
      ax: cyl === null ? null : line.ax,
      add_power: addPower,
      unit_price: line.unitPrice,
      discount_pct: line.discountPct,
      quantity: line.quantity,
      // Daily-stock lines keep their purchase price for separate reporting.
      ...(line.stockSource === "daily" && !rx
        ? { unit_cost: line.unitCost }
        : {}),
      // The lab job fields exist only on RX lines.
      ...(rx
        ? {
            unit_cost: line.unitCost,
            supplier_id: line.supplierId,
            rx_dia: line.rxDia,
            rx_base: line.rxBase,
            rx_fitting_height: line.rxFittingHeight,
            rx_prism: line.rxPrism,
            rx_ipd: line.rxIpd,
            rx_status: receivedAt
              ? ("received" as const)
              : ("ordered" as const),
            received_at: receivedAt,
          }
        : {}),
    };
  });

  const { error: insertError } = await supabase
    .from("order_lines")
    .insert(rows);
  if (insertError) {
    throw new Error(describePostgresError(insertError, "save the lines"));
  }
}

/** A service has no stock behind it, so it cannot come from the daily register. */
function refuseDailyService(
  line: { stockSource: "normal" | "daily" },
  product: { name: string; category: string },
): void {
  if (line.stockSource === "daily" && product.category === "services") {
    throw new Error(
      `${product.name} is a service and cannot be deducted from daily stock.`,
    );
  }
}

/**
 * Replace the stock items on a reopened combined RX invoice, each from normal
 * stock or the daily register. Its lens lines are left as they are: they keep
 * their lab status and are billed with the invoice.
 */
export async function replaceRxInvoiceStockLines(
  invoiceId: string,
  lines: OrderPayload["lines"],
): Promise<void> {
  const { supabase } = await requireUser();

  const { data: invoice, error: invoiceError } = await supabase
    .from("orders")
    .select("combines_rx, issued_at, voided_at")
    .eq("id", invoiceId)
    .maybeSingle();
  if (invoiceError) {
    throw new Error(describePostgresError(invoiceError, "load the invoice"));
  }
  if (
    !invoice ||
    !invoice.combines_rx ||
    invoice.issued_at !== null ||
    invoice.voided_at !== null
  ) {
    throw new Error(
      "Only a reopened, combined RX invoice can have its stock items changed here.",
    );
  }

  const productIds = [
    ...new Set(
      lines
        .map((line) => line.productId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const { data: products, error: productError } = await supabase
    .from("products")
    .select("id, name, unit, category, tracks_power, is_rx")
    .in("id", productIds);
  if (productError) {
    throw new Error(describePostgresError(productError, "read the products"));
  }
  const byId = new Map((products ?? []).map((p) => [p.id, p]));

  // Every item is checked before the old ones are cleared, so a refused item
  // leaves the invoice's stock items as they were.
  const items = lines.map((line) => {
    const product = line.productId ? byId.get(line.productId) : undefined;
    if (!product || product.is_rx) {
      throw new Error("A stock item must be a shelf product, not an RX lens.");
    }
    refuseDailyService(line, product);
    // Same rules as a normal line: a blank SPH on a lens is plano, and zero
    // cylinder or addition is stored as none.
    const cyl = line.cyl === 0 ? null : line.cyl;
    const addPower = line.addPower === 0 ? null : line.addPower;
    return {
      product_id: product.id,
      product_name: product.name,
      unit: product.unit,
      eye: line.eye ? line.eye : null,
      sph: line.sph ?? (product.tracks_power ? 0 : null),
      cyl,
      ax: cyl === null ? null : line.ax,
      add_power: addPower,
      unit_price: line.unitPrice,
      discount_pct: line.discountPct,
      quantity: line.quantity,
      stock_source: line.stockSource,
      // The stock item is for this patient, printed above it on the invoice.
      patient_name: line.patientName ?? null,
      // Daily items keep their purchase price for separate reporting.
      unit_cost: line.stockSource === "daily" ? line.unitCost : null,
    };
  });

  const { error: clearError } = await supabase
    .from("order_lines")
    .delete()
    .eq("order_id", invoiceId)
    .is("rx_status", null);
  if (clearError) {
    throw new Error(
      describePostgresError(clearError, "update the stock items"),
    );
  }

  const { data: last, error: lastError } = await supabase
    .from("order_lines")
    .select("line_no")
    .eq("order_id", invoiceId)
    .order("line_no", { ascending: false })
    .limit(1);
  if (lastError) {
    throw new Error(describePostgresError(lastError, "update the stock items"));
  }
  const lastLineNo = last?.[0]?.line_no ?? 0;

  const rows = items.map((item, index) => ({
    ...item,
    order_id: invoiceId,
    line_no: lastLineNo + index + 1,
  }));
  if (rows.length === 0) return;

  const { error: insertError } = await supabase
    .from("order_lines")
    .insert(rows);
  if (insertError) {
    throw new Error(describePostgresError(insertError, "save the stock items"));
  }

  logger.info("RX invoice stock items replaced", {
    invoiceId,
    items: rows.length,
  });
}

/**
 * Change the lenses on a reopened combined RX invoice: each lens's power,
 * quantity, discount and sale price, and the patient of each RX order on it.
 *
 * The database changes the invoice's copies and the RX orders they came from in
 * one transaction (migration 0051), so the RX list never shows a power, price or
 * patient the invoice does not.
 */
export async function updateRxInvoiceLenses(
  invoiceId: string,
  lenses: RxInvoiceLensesPayload,
): Promise<void> {
  const { supabase } = await requireUser();

  const { error } = await supabase.rpc("update_rx_invoice_lenses", {
    p_invoice_id: invoiceId,
    p_patients: lenses.patients.map((patient) => ({
      rx_no: patient.rxNo,
      patient_name: patient.patientName,
    })),
    p_lines: lenses.lines.map((line) => {
      // The same rules as any line: a lens with no SPH is plano, zero CYL or
      // ADD is stored as none, and an axis means nothing without a cylinder.
      const cyl = line.cyl === 0 ? null : line.cyl;
      return {
        id: line.id,
        sph: line.sph ?? 0,
        cyl,
        ax: cyl === null ? null : line.ax,
        add_power: line.addPower === 0 ? null : line.addPower,
        unit_price: line.unitPrice,
        discount_pct: line.discountPct,
        quantity: line.quantity,
      };
    }),
  });
  if (error) throw new Error(describePostgresError(error, "save the lenses"));

  logger.info("RX invoice lenses updated", {
    invoiceId,
    lenses: lenses.lines.length,
  });
}

/**
 * Save everything the reopened-invoice form changes. The lenses go first: the
 * database checks them against their RX orders and refuses all of it if one
 * does not match. The stock items follow, and saving again repeats both safely.
 */
export async function saveRxInvoice(
  invoiceId: string,
  lenses: RxInvoiceLensesPayload,
  stockLines: OrderPayload["lines"],
): Promise<void> {
  await updateRxInvoiceLenses(invoiceId, lenses);
  await replaceRxInvoiceStockLines(invoiceId, stockLines);
}

/** Invoice numbers per `in` filter: a long list overflows the request URL. */
const INVOICE_LOOKUP_BATCH = 100;

/** The order id behind each invoice number, so a list can link to the invoice. */
export async function getOrderIdsByInvoiceNo(
  invoiceNos: number[],
): Promise<Map<number, string>> {
  const unique = [...new Set(invoiceNos)];
  if (unique.length === 0) return new Map();

  const { supabase } = await requireUser();
  const batches = await Promise.all(
    chunk(unique, INVOICE_LOOKUP_BATCH).map((numbers) =>
      supabase
        .from("orders")
        .select("id, invoice_no")
        .in("invoice_no", numbers),
    ),
  );

  const orderIds = new Map<number, string>();
  for (const { data, error } of batches) {
    if (error) {
      throw new Error(describePostgresError(error, "load the invoices"));
    }
    for (const row of data ?? []) {
      if (row.invoice_no !== null) orderIds.set(row.invoice_no, row.id);
    }
  }
  return orderIds;
}

export async function getOrder(id: string): Promise<OrderWithLines | null> {
  const { supabase } = await requireUser();

  const { data: order, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(describePostgresError(error, "load the order"));
  if (!order) return null;

  const [lines, customer] = await Promise.all([
    supabase
      .from("order_lines")
      .select("*")
      .eq("order_id", id)
      .order("line_no"),
    supabase
      .from("customers")
      .select("*")
      .eq("id", order.bill_to_customer_id)
      .maybeSingle(),
  ]);

  if (lines.error) {
    throw new Error(describePostgresError(lines.error, "load the lines"));
  }

  return {
    ...order,
    lines: lines.data ?? [],
    customer: customer.data ?? null,
  };
}

/** Lines are read for this many invoices at a time, so each request stays small. */
const LINE_LOOKUP_BATCH = 100;

/**
 * An order's id and invoice number: enough to link to it, without reading its
 * lines or customer the way `getOrder` does.
 */
export async function getOrderReference(
  id: string,
): Promise<Pick<
  Order,
  "id" | "invoice_no" | "reserved_invoice_no" | "issued_at"
> | null> {
  const { supabase } = await requireUser();

  // A reopened invoice holds its number in reserved_invoice_no until it is
  // issued again, so both are read.
  const { data, error } = await supabase
    .from("orders")
    .select("id, invoice_no, reserved_invoice_no, issued_at")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(describePostgresError(error, "load the invoice"));
  return data;
}

/**
 * Every issued invoice a shop holds, oldest first, each with its lines — the
 * input to its combined PDF. Read page by page, so no invoice or line is cut
 * off at the database's row limit.
 */
export async function listIssuedInvoicesForCustomer(
  customer: Customer,
): Promise<OrderWithLines[]> {
  const { supabase } = await requireUser();

  const orders = await selectAllPages((from, to) =>
    supabase
      .from("orders")
      .select("*")
      .eq("bill_to_customer_id", customer.id)
      .not("issued_at", "is", null)
      .order("invoice_no")
      .range(from, to),
  ).catch((e: unknown) => {
    throw new Error(describePostgresError(e, "load the invoices"));
  });
  if (orders.length === 0) return [];

  // Batched by invoice, not one query per invoice. (order_id, line_no) is
  // unique, so it is a stable key for paging through the lines.
  const lineBatches = await Promise.all(
    chunk(
      orders.map((order) => order.id),
      LINE_LOOKUP_BATCH,
    ).map((orderIds) =>
      selectAllPages((from, to) =>
        supabase
          .from("order_lines")
          .select("*")
          .in("order_id", orderIds)
          .order("order_id")
          .order("line_no")
          .range(from, to),
      ),
    ),
  ).catch((e: unknown) => {
    throw new Error(describePostgresError(e, "load the invoice lines"));
  });

  const linesByOrder = new Map<string, OrderLine[]>();
  for (const line of lineBatches.flat()) {
    const list = linesByOrder.get(line.order_id) ?? [];
    list.push(line);
    linesByOrder.set(line.order_id, list);
  }

  return orders.map((order) => ({
    ...order,
    lines: linesByOrder.get(order.id) ?? [],
    customer,
  }));
}

/**
 * The columns the order lists draw: the Orders, Invoices and dashboard pages
 * show nothing else. The rest of an order (addresses, notes, delivery, the
 * billing snapshot) is left unread, so every list row is a fraction of the size.
 */
const ORDER_LIST_COLUMNS =
  "id, order_no, invoice_no, reserved_invoice_no, status, priority, bill_to_customer_id, bill_to_shop, amount_incl_tax, issued_at, created_at, voided_at, billed_in" as const;

export type OrderListRow = Pick<
  Order,
  | "id"
  | "order_no"
  | "invoice_no"
  | "reserved_invoice_no"
  | "status"
  | "priority"
  | "bill_to_customer_id"
  | "bill_to_shop"
  | "amount_incl_tax"
  | "issued_at"
  | "created_at"
  | "voided_at"
  | "billed_in"
>;

export interface ListOrdersOptions {
  /** `true` for issued invoices, `false` for open drafts. */
  issued?: boolean;
  /**
   * `false` for stock work only, with no RX orders and no combined RX invoices;
   * `true` for RX orders only; omit for both.
   */
  rx?: boolean;
  /** Only orders billed to these shops. An empty list matches nothing. */
  customerIds?: string[];
  /** Only the order holding this invoice number. */
  invoiceNo?: number;
  limit?: number;
}

export async function listOrders({
  issued,
  rx,
  customerIds,
  invoiceNo,
  limit = 100,
}: ListOrdersOptions = {}): Promise<OrderListRow[]> {
  if (customerIds?.length === 0) return [];
  const { supabase } = await requireUser();

  let query = supabase.from("orders").select(ORDER_LIST_COLUMNS).limit(limit);
  if (invoiceNo !== undefined) query = query.eq("invoice_no", invoiceNo);
  if (rx === true) query = query.eq("is_rx", true);
  // A combined RX invoice is not an RX order itself, but it bills RX work, so
  // it stays with the RX screens rather than the stock orders.
  if (rx === false) query = query.eq("is_rx", false).eq("combines_rx", false);
  if (customerIds) query = query.in("bill_to_customer_id", customerIds);

  query =
    issued === true
      ? query
          .not("issued_at", "is", null)
          .order("invoice_no", { ascending: false })
      : issued === false
        ? query.is("issued_at", null).order("created_at", { ascending: false })
        : query.order("created_at", { ascending: false });

  const { data, error } = await query;
  if (error) throw new Error(describePostgresError(error, "load orders"));
  return data ?? [];
}

/**
 * Issue the invoice.
 *
 * One transaction in the database: stock comes off the bins, the number is
 * taken, the totals are computed from the lines it holds — not from anything
 * sent from here — and the ledger entry is posted. If any part fails, none of
 * it happened.
 */
export async function issueInvoice(
  payload: IssueInvoicePayload,
): Promise<Order> {
  const { supabase } = await requireUser();

  const { data, error } = await supabase.rpc("issue_invoice", {
    p_order_id: payload.orderId,
    p_freight: payload.freight,
    p_gst_rate: payload.gstRate,
    p_additional_tax_rate: payload.additionalTaxRate,
  });

  if (error) throw new Error(describePostgresError(error, "issue the invoice"));

  logger.info("Invoice issued", {
    orderId: payload.orderId,
    invoiceNo: data.invoice_no,
  });

  return data;
}

/** Return the stock and reverse the ledger. Issued invoices cannot be edited. */
export async function voidInvoice(
  orderId: string,
  reason: string,
): Promise<Order> {
  const { supabase } = await requireUser();

  const { data, error } = await supabase.rpc("void_invoice", {
    p_order_id: orderId,
    p_reason: reason,
  });

  if (error) throw new Error(describePostgresError(error, "void the invoice"));

  logger.warn("Invoice voided", { orderId, reason });
  return data;
}

/** Reverse an issued invoice and return the same order as an editable draft. */
export async function reopenInvoice(orderId: string): Promise<Order> {
  const { supabase } = await requireUser();

  const { data, error } = await supabase.rpc("reopen_invoice", {
    p_order_id: orderId,
  });
  if (error)
    throw new Error(describePostgresError(error, "reopen the invoice"));

  logger.warn("Invoice reopened for editing", { orderId });
  return data;
}

/** Delete an invoice after the database reverses its stock and ledger posts. */
export async function deleteInvoice(orderId: string): Promise<void> {
  const { supabase } = await requireUser();

  // Kept in Recently deleted for 7 days, with its stock and ledger postings.
  const { error } = await supabase.rpc("trash_order", {
    p_order_id: orderId,
  });
  if (error)
    throw new Error(describePostgresError(error, "delete the invoice"));

  logger.warn("Invoice moved to Recently deleted", { orderId });
}

export interface DeliveryUpdate {
  orderId: string;
  status: "dispatched" | "delivered";
  courierName?: string | null;
  trackingNo?: string | null;
  deliveredBy?: string | null;
  note?: string | null;
}

export interface PairPatientUpdate {
  orderId: string;
  /** The lines of one pair, or the single line of a lone eye. */
  lineIds: string[];
  patientName: string | null;
}

/**
 * Name, rename or clear the patient for one lens pair of an order. The name is
 * optional, so a null clears it.
 *
 * Allowed on an issued invoice: the name is a label, and the figures stay as
 * issued (migration 0040 lets this one field change). Refused for a voided
 * invoice, for an order already folded into a combined invoice (that invoice
 * holds its own copy), and for RX work, whose patients come from the job cards.
 */
export async function setPairPatient(update: PairPatientUpdate): Promise<void> {
  const { supabase } = await requireUser();

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("is_rx, combines_rx, billed_in, voided_at")
    .eq("id", update.orderId)
    .maybeSingle();

  if (orderError) {
    throw new Error(describePostgresError(orderError, "load the order"));
  }
  if (!order) throw new Error("That order could not be found.");
  if (order.is_rx || order.combines_rx) {
    throw new Error("RX work takes its patient names from the RX job cards.");
  }
  if (order.billed_in) {
    throw new Error(
      "This order is part of a combined invoice, so its names are fixed there.",
    );
  }
  if (order.voided_at) {
    throw new Error("A voided invoice cannot be changed.");
  }

  const { data: updated, error } = await supabase
    .from("order_lines")
    .update({ patient_name: update.patientName })
    .eq("order_id", update.orderId)
    .in("id", update.lineIds)
    .select("id");

  if (error) {
    throw new Error(describePostgresError(error, "save the patient"));
  }
  if ((updated?.length ?? 0) !== update.lineIds.length) {
    throw new Error(
      "Some of those lines are no longer on this order. Refresh and try again.",
    );
  }
}

/** Move an order along its lifecycle. Allowed even on an issued invoice. */
export async function updateDelivery(update: DeliveryUpdate): Promise<Order> {
  const { supabase } = await requireUser();

  const now = new Date().toISOString();

  let patch;
  if (update.status === "dispatched") {
    patch = {
      status: "dispatched" as const,
      dispatched_at: now,
      courier_name: update.courierName ?? null,
      tracking_no: update.trackingNo ?? null,
    };
  } else {
    // The database requires a dispatch timestamp on anything delivered. A
    // worker reporting "delivered" on an order that was never marked
    // dispatched is normal — back-fill it rather than refuse the report.
    const { data: existing } = await supabase
      .from("orders")
      .select("dispatched_at")
      .eq("id", update.orderId)
      .maybeSingle();

    patch = {
      status: "delivered" as const,
      dispatched_at: existing?.dispatched_at ?? now,
      delivered_at: now,
      delivered_by: update.deliveredBy ?? null,
      delivery_note: update.note ?? null,
    };
  }

  const { data, error } = await supabase
    .from("orders")
    .update(patch)
    .eq("id", update.orderId)
    .select()
    .single();

  if (error) {
    throw new Error(describePostgresError(error, "update the delivery"));
  }

  logger.info("Delivery updated", {
    orderId: update.orderId,
    status: update.status,
  });
  return data;
}

/**
 * Delete a draft order outright.
 *
 * Only ever a draft. An issued invoice is a business record — it is voided,
 * which returns the stock and reverses the ledger while keeping the document
 * and its number on file. The database enforces this too: ledger entries and
 * stock movements reference the order with ON DELETE RESTRICT, so anything
 * that has actually moved money or stock cannot be deleted even by mistake.
 *
 * Lines cascade with the order.
 */
export async function deleteOrder(id: string): Promise<void> {
  const { supabase } = await requireUser();

  const { data: order, error: readError } = await supabase
    .from("orders")
    .select("id, order_no, invoice_no, issued_at, billed_in")
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    throw new Error(describePostgresError(readError, "load the order"));
  }
  if (!order) return;

  if (order.issued_at !== null) {
    throw new Error(
      `Invoice ${order.invoice_no} has been issued, so it cannot be deleted. Void it instead — that returns the stock and credits the customer, and keeps the invoice on record.`,
    );
  }
  if (order.billed_in !== null) {
    throw new Error(
      "This RX order is already on an invoice, so it cannot be deleted.",
    );
  }

  // Kept in Recently deleted for 7 days.
  const { error } = await supabase.rpc("trash_order", { p_order_id: id });

  if (error) throw new Error(describePostgresError(error, "delete the order"));

  logger.info("Draft order moved to Recently deleted", {
    orderId: id,
    orderNo: order.order_no,
  });
}

export interface ReadyOrder {
  id: string;
  orderNo: number;
  externalRef: string | null;
  isDaily: boolean;
  createdAt: string;
  lineCount: number;
  total: number;
}

export interface ReadyOrdersShop {
  customerId: string;
  shopName: string;
  orders: ReadyOrder[];
  total: number;
}

/**
 * Saved orders not yet invoiced, grouped by shop — what "Generate invoice"
 * can put on one invoice. `daily` limits it to daily orders.
 */
export async function listOrdersReadyToInvoice(
  filter: { daily?: boolean } = {},
): Promise<ReadyOrdersShop[]> {
  const { supabase } = await requireUser();

  let query = supabase
    .from("orders")
    .select(
      "id, order_no, external_order_ref, is_daily, created_at, bill_to_customer_id",
    )
    .eq("is_rx", false)
    .eq("combines_rx", false)
    .eq("combines_orders", false)
    .is("issued_at", null)
    .is("voided_at", null)
    .is("billed_in", null)
    .neq("status", "cancelled")
    .order("order_no")
    .limit(500);
  if (filter.daily) query = query.eq("is_daily", true);

  const { data: orders, error } = await query;
  if (error) {
    throw new Error(describePostgresError(error, "load orders to invoice"));
  }
  if (!orders || orders.length === 0) return [];

  const ids = orders.map((o) => o.id);
  const [lines, customers] = await Promise.all([
    selectAllPages((from, to) =>
      supabase
        .from("order_lines")
        .select("id, order_id, line_total")
        .in("order_id", ids)
        .order("id")
        .range(from, to),
    ).catch((e: unknown) => {
      throw new Error(describePostgresError(e, "load orders to invoice"));
    }),
    supabase
      .from("customers")
      .select("id, shop_name")
      .in("id", [...new Set(orders.map((o) => o.bill_to_customer_id))]),
  ]);
  if (customers.error) {
    throw new Error(
      describePostgresError(customers.error, "load orders to invoice"),
    );
  }

  const shopName = new Map(
    (customers.data ?? []).map((c) => [c.id, c.shop_name]),
  );
  const byShop = new Map<string, ReadyOrdersShop>();

  const linesByOrder = groupBy(lines, (line) => line.order_id);
  for (const order of orders) {
    const own = linesByOrder.get(order.id) ?? [];
    // An order with nothing on it would only be refused by the database.
    if (own.length === 0) continue;
    const total = own.reduce((sum, l) => sum + l.line_total, 0);
    const shop = byShop.get(order.bill_to_customer_id) ?? {
      customerId: order.bill_to_customer_id,
      shopName: shopName.get(order.bill_to_customer_id) ?? "—",
      orders: [],
      total: 0,
    };
    shop.orders.push({
      id: order.id,
      orderNo: order.order_no,
      externalRef: order.external_order_ref,
      isDaily: order.is_daily,
      createdAt: order.created_at,
      lineCount: own.length,
      total,
    });
    shop.total += total;
    byShop.set(order.bill_to_customer_id, shop);
  }

  return [...byShop.values()].sort((a, b) =>
    a.shopName.localeCompare(b.shopName),
  );
}

/**
 * One invoice for the chosen saved orders of one shop: lines copied, stock
 * and daily register moved, ledger posted — all in one transaction.
 * Returns the new invoice's order id.
 */
export async function issueOrdersInvoice(input: {
  customerId: string;
  orderIds: string[];
}): Promise<string> {
  const { supabase } = await requireUser();

  const { data, error } = await supabase.rpc("issue_orders_invoice", {
    p_customer_id: input.customerId,
    p_order_ids: input.orderIds,
  });
  if (error) throw new Error(describePostgresError(error, "issue the invoice"));

  logger.info("Combined invoice issued", {
    customerId: input.customerId,
    orders: input.orderIds.length,
    invoiceNo: data.invoice_no,
  });
  return data.id;
}
