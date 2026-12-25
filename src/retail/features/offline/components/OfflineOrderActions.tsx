"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/retail/components/ui/button";
import { Input } from "@/retail/components/ui/input";
import { Label } from "@/retail/components/ui/label";
import { ORDER_STATUS, PAYMENT_METHODS } from "@/retail/constants/app";
import {
  newOperationEnvelope,
  queueChange,
} from "@/retail/features/offline/outbox";
import { formatMoney } from "@/retail/lib/format";
import { OFFLINE_STATUS_VALUES } from "@/retail/lib/validations/offline.schema";

import type { QueueResult } from "@/retail/features/offline/outbox";
import type { OrderStatus, PaymentMethod } from "@/retail/types/domain";

interface OfflineOrderActionsProps {
  orderId: string;
  status: OrderStatus;
  balance: number;
  currency: string;
}

const METHODS = Object.keys(PAYMENT_METHODS) as PaymentMethod[];

/**
 * Payment and status changes made without a connection. Each one is saved on the
 * device and sent when online. Delivery is not offered here: it takes a payment
 * and is recorded by the shop once the device is back online.
 */
export function OfflineOrderActions({
  orderId,
  status,
  balance,
  currency,
}: OfflineOrderActionsProps) {
  const canPay = status !== "cancelled" && balance > 0;
  const canChangeStatus = status !== "delivered" && status !== "cancelled";

  return (
    <section
      aria-labelledby="offline-order-actions"
      className="card-surface space-y-5 p-5 sm:p-6"
    >
      <h2
        id="offline-order-actions"
        className="font-retail-heading text-lg font-semibold"
      >
        Make a change
      </h2>
      <p className="text-retail-muted-foreground text-sm">
        Saved on this device until the shop receives it. Totals on this page
        show the last saved copy until then.
      </p>
      {canPay && (
        <PaymentForm orderId={orderId} balance={balance} currency={currency} />
      )}
      {canChangeStatus && <StatusForm orderId={orderId} status={status} />}
      {!canPay && !canChangeStatus && (
        <p className="text-retail-muted-foreground text-sm">
          Nothing to change on this order.
        </p>
      )}
    </section>
  );
}

function PaymentForm({
  orderId,
  balance,
  currency,
}: {
  orderId: string;
  balance: number;
  currency: string;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [result, setResult] = useState<QueueResult | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(amount);
    if (Number.isFinite(value) && value > balance) {
      setResult({
        ok: false,
        message: `That is more than the balance due, ${formatMoney(balance, currency)}.`,
      });
      return;
    }
    const outcome = await queueChange({
      ...newOperationEnvelope(),
      kind: "add_payment",
      orderId,
      amount,
      method,
    });
    setResult(outcome);
    if (outcome.ok) setAmount("");
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="space-y-3"
      aria-label="Record a payment"
    >
      <h3 className="text-sm font-semibold">Record a payment</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="offline-payment-amount">Amount</Label>
          <Input
            id="offline-payment-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Up to ${balance}`}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="offline-payment-method">Paid by</Label>
          <select
            id="offline-payment-method"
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
        </div>
        <Button type="submit">Save payment</Button>
      </div>
      <Feedback result={result} />
    </form>
  );
}

function StatusForm({
  orderId,
  status,
}: {
  orderId: string;
  status: OrderStatus;
}) {
  const [next, setNext] = useState<OrderStatus>(status);
  const [result, setResult] = useState<QueueResult | null>(null);
  const options = OFFLINE_STATUS_VALUES.filter((s) => s !== status);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const outcome = await queueChange({
      ...newOperationEnvelope(),
      kind: "set_status",
      orderId,
      status: next,
      baseStatus: status,
    });
    setResult(outcome);
    if (outcome.ok) setNext(status);
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="space-y-3"
      aria-label="Change the order status"
    >
      <h3 className="text-sm font-semibold">Change status</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="offline-order-status">New status</Label>
          <select
            id="offline-order-status"
            value={next}
            onChange={(e) => setNext(e.target.value as OrderStatus)}
            className="border-retail-input bg-retail-card rounded-retail-lg h-10 w-full border px-3 text-sm"
          >
            <option value={status}>
              {ORDER_STATUS[status].label} (current)
            </option>
            {options.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS[s].label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline" disabled={next === status}>
          Save status
        </Button>
      </div>
      <Feedback result={result} />
    </form>
  );
}

function Feedback({ result }: { result: QueueResult | null }) {
  if (!result) return null;
  return (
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
  );
}
