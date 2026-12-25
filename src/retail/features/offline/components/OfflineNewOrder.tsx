"use client";

import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import type { FormEvent, ReactNode } from "react";

import { Button } from "@/retail/components/ui/button";
import { Input } from "@/retail/components/ui/input";
import { Label } from "@/retail/components/ui/label";
import { PAYMENT_METHODS } from "@/retail/constants/app";
import {
  newOperationEnvelope,
  queueChange,
} from "@/retail/features/offline/outbox";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { formatMoney } from "@/retail/lib/format";

import type { QueueResult } from "@/retail/features/offline/outbox";
import type { OfflineShop } from "@/retail/features/offline/types";
import type { PaymentMethod } from "@/retail/types/domain";

interface OrderLine {
  key: number;
  itemId: string;
  description: string;
  qty: string;
  price: string;
}

const METHODS = Object.keys(PAYMENT_METHODS) as PaymentMethod[];
const EMPTY_EYE = {
  sph: "",
  cyl: "",
  axis: "",
  add: "",
  prism: "",
  pd: "",
  hd: "",
};
const MAX_LINES = 30;

/**
 * A new order taken without a connection. It gets a temporary number on this
 * device; the shop gives it the real number once the order is sent. Prescriptions
 * are added when the order is entered online.
 */
export function OfflineNewOrder({ shop }: { shop: OfflineShop }) {
  const { settings, items } = shop.snapshot;
  const money = (n: number) => formatMoney(n, settings.currency);
  const [lines, setLines] = useState<OrderLine[]>([
    { key: 1, itemId: "", description: "", qty: "1", price: "" },
  ]);
  const [nextKey, setNextKey] = useState(2);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [discount, setDiscount] = useState("");
  const [advance, setAdvance] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [lensSource, setLensSource] = useState<"stock" | "lab">("stock");
  const [labName, setLabName] = useState("");
  const [remarks, setRemarks] = useState("");
  const [result, setResult] = useState<QueueResult | null>(null);

  const subtotal = lines.reduce(
    (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.price) || 0),
    0,
  );

  const updateLine = (key: number, patch: Partial<OrderLine>) =>
    setLines((current) =>
      current.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    );

  const pickItem = (key: number, itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (!item) return updateLine(key, { itemId: "" });
    updateLine(key, {
      itemId,
      description: [item.brand, item.name].filter(Boolean).join(" "),
      price: String(item.price),
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const outcome = await queueChange({
      ...newOperationEnvelope(),
      kind: "create_order",
      tempOrderId: crypto.randomUUID(),
      values: {
        phone,
        name,
        address,
        rx_source: "none",
        rx: { r: EMPTY_EYE, l: EMPTY_EYE },
        prescribed_by: "",
        checked_by: "",
        items: lines.map((l) => ({
          item_id: l.itemId,
          description: l.description,
          qty: l.qty,
          price: l.price,
          cost: "",
        })),
        lens_source: lensSource,
        lab_name: labName,
        order_date: shop.today,
        delivery_date: deliveryDate,
        discount,
        advance,
        method,
        remarks,
      },
    });
    setResult(outcome);
    if (outcome.ok) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="space-y-6"
      aria-labelledby="offline-new-order-title"
    >
      <div>
        <a
          href={offlineHref("/orders")}
          className="text-retail-muted-foreground text-sm font-medium underline-offset-4 hover:underline"
        >
          Back to orders
        </a>
        <h1
          id="offline-new-order-title"
          className="font-retail-heading mt-2 text-3xl font-bold"
        >
          New order
        </h1>
        <p className="text-retail-muted-foreground mt-1 text-sm">
          Saved on this device until it is sent. It gets its order number then.
          Add prescriptions when you are online.
        </p>
      </div>

      <section
        className="card-surface grid gap-4 p-5 sm:grid-cols-2 sm:p-6"
        aria-label="Customer"
      >
        <Field id="offline-order-phone" label="Phone">
          <Input
            id="offline-order-phone"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </Field>
        <Field id="offline-order-name" label="Customer name">
          <Input
            id="offline-order-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Field>
        <Field
          id="offline-order-address"
          label="Address (optional)"
          className="sm:col-span-2"
        >
          <Input
            id="offline-order-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>
      </section>

      <section
        className="card-surface space-y-4 p-5 sm:p-6"
        aria-labelledby="offline-order-lines"
      >
        <h2 id="offline-order-lines" className="text-lg font-semibold">
          Items
        </h2>
        {lines.map((line, index) => (
          <div
            key={line.key}
            className="grid gap-3 border-b pb-4 last:border-b-0 last:pb-0 sm:grid-cols-[1fr_1.4fr_5rem_7rem_auto] sm:items-end"
          >
            <Field
              id={`offline-line-item-${line.key}`}
              label={`Item ${index + 1} from stock (optional)`}
            >
              <select
                id={`offline-line-item-${line.key}`}
                value={line.itemId}
                onChange={(e) => pickItem(line.key, e.target.value)}
                className="border-retail-input bg-retail-card rounded-retail-lg h-10 w-full border px-3 text-sm"
              >
                <option value="">Not from stock</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {[i.brand, i.name].filter(Boolean).join(" ")} ·{" "}
                    {money(i.price)}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={`offline-line-desc-${line.key}`} label="Description">
              <Input
                id={`offline-line-desc-${line.key}`}
                value={line.description}
                onChange={(e) =>
                  updateLine(line.key, { description: e.target.value })
                }
                required
              />
            </Field>
            <Field id={`offline-line-qty-${line.key}`} label="Qty">
              <Input
                id={`offline-line-qty-${line.key}`}
                inputMode="numeric"
                value={line.qty}
                onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                required
              />
            </Field>
            <Field id={`offline-line-price-${line.key}`} label="Price">
              <Input
                id={`offline-line-price-${line.key}`}
                inputMode="decimal"
                value={line.price}
                onChange={(e) =>
                  updateLine(line.key, { price: e.target.value })
                }
                required
                className="text-right"
              />
            </Field>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove item ${index + 1}`}
              disabled={lines.length === 1}
              onClick={() =>
                setLines((current) => current.filter((l) => l.key !== line.key))
              }
            >
              <Trash2Icon />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={lines.length >= MAX_LINES}
            onClick={() => {
              setLines((current) => [
                ...current,
                {
                  key: nextKey,
                  itemId: "",
                  description: "",
                  qty: "1",
                  price: "",
                },
              ]);
              setNextKey((k) => k + 1);
            }}
          >
            <PlusIcon /> Add item
          </Button>
          <p className="font-retail-mono text-sm font-semibold">
            Subtotal {money(subtotal)}
          </p>
        </div>
      </section>

      <section
        className="card-surface grid gap-4 p-5 sm:grid-cols-2 sm:p-6"
        aria-label="Payment and delivery"
      >
        <Field id="offline-order-discount" label="Discount">
          <Input
            id="offline-order-discount"
            inputMode="decimal"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </Field>
        <Field id="offline-order-advance" label="Advance paid">
          <Input
            id="offline-order-advance"
            inputMode="decimal"
            value={advance}
            onChange={(e) => setAdvance(e.target.value)}
          />
        </Field>
        <Field id="offline-order-method" label="Advance paid by">
          <select
            id="offline-order-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="border-retail-input bg-retail-card rounded-retail-lg h-10 w-full border px-3 text-sm"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHODS[m]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="offline-order-delivery" label="Delivery date (optional)">
          <Input
            id="offline-order-delivery"
            type="date"
            min={shop.today}
            value={deliveryDate}
            onChange={(e) => setDeliveryDate(e.target.value)}
          />
        </Field>
        <Field id="offline-order-lens" label="Lenses">
          <select
            id="offline-order-lens"
            value={lensSource}
            onChange={(e) => setLensSource(e.target.value as "stock" | "lab")}
            className="border-retail-input bg-retail-card rounded-retail-lg h-10 w-full border px-3 text-sm"
          >
            <option value="stock">From stock</option>
            <option value="lab">Sent to a lab</option>
          </select>
        </Field>
        {lensSource === "lab" && (
          <Field id="offline-order-lab" label="Lab name">
            <Input
              id="offline-order-lab"
              value={labName}
              onChange={(e) => setLabName(e.target.value)}
            />
          </Field>
        )}
        <Field
          id="offline-order-remarks"
          label="Remarks (optional)"
          className="sm:col-span-2"
        >
          <Input
            id="offline-order-remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            maxLength={500}
          />
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit">Save order on this device</Button>
        {result && (
          <p
            role="status"
            className={
              result.ok
                ? "text-retail-success text-sm"
                : "text-retail-destructive text-sm"
            }
          >
            {result.message}
          </p>
        )}
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
