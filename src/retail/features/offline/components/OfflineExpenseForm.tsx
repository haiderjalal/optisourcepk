"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/retail/components/ui/button";
import { Input } from "@/retail/components/ui/input";
import { Label } from "@/retail/components/ui/label";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/retail/constants/app";
import {
  newOperationEnvelope,
  queueChange,
} from "@/retail/features/offline/outbox";
import { cn } from "@/retail/lib/utils";

import type { QueueResult } from "@/retail/features/offline/outbox";
import type { PaymentMethod } from "@/retail/types/domain";

const METHODS = Object.keys(PAYMENT_METHODS) as PaymentMethod[];

/** An expense saved on this device, sent when online. Same fields as the online form. */
export function OfflineExpenseForm({ today }: { today: string }) {
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [spentOn, setSpentOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<QueueResult | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const outcome = await queueChange({
      ...newOperationEnvelope(),
      kind: "add_expense",
      spent_on: spentOn,
      category: category.trim(),
      note,
      amount,
      method,
    });
    setResult(outcome);
    if (outcome.ok) {
      setCategory("");
      setAmount("");
      setNote("");
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="card-surface space-y-4 p-5 sm:p-6"
      aria-labelledby="offline-expense-title"
    >
      <h2 id="offline-expense-title" className="text-lg font-semibold">
        Add an expense
      </h2>
      <div
        role="radiogroup"
        aria-label="Category"
        className="flex flex-wrap gap-1.5"
      >
        {EXPENSE_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === category}
            onClick={() => setCategory(c)}
            className={cn(
              "h-8 rounded-full border px-3 text-sm font-medium",
              c === category
                ? "bg-retail-foreground text-retail-background border-transparent"
                : "bg-retail-card text-retail-muted-foreground",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_10rem]">
        <div className="space-y-1.5">
          <Label htmlFor="offline-expense-category">Category</Label>
          <Input
            id="offline-expense-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Pick above or type"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="offline-expense-amount">Amount</Label>
          <Input
            id="offline-expense-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="text-right font-semibold"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="offline-expense-date">Date</Label>
          <Input
            id="offline-expense-date"
            type="date"
            value={spentOn}
            max={today}
            onChange={(e) => setSpentOn(e.target.value)}
            required
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="offline-expense-method">Paid by</Label>
          <select
            id="offline-expense-method"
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
        <div className="space-y-1.5">
          <Label htmlFor="offline-expense-note">Note (optional)</Label>
          <Input
            id="offline-expense-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
          />
        </div>
        <Button type="submit">Save expense</Button>
      </div>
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
    </form>
  );
}
