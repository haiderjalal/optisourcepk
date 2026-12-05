"use client";

import { useFormState, type UseFormReturn } from "react-hook-form";
import { HistoryIcon, UserRoundCheckIcon } from "lucide-react";

import { SuggestInput } from "@/retail/components/shared/SuggestInput";
import { Input } from "@/retail/components/ui/input";
import { Label } from "@/retail/components/ui/label";
import {
  findCustomersByPhone,
  type CustomerMatch,
} from "@/retail/features/orders/actions";
import { formatDate } from "@/retail/lib/format";
import type {
  OrderFormValues,
  OrderInput,
} from "@/retail/lib/validations/order.schema";

interface CustomerFieldsProps {
  form: UseFormReturn<OrderFormValues, unknown, OrderInput>;
  returning: CustomerMatch | null;
  onPick: (customer: CustomerMatch) => void;
  onUseLastRx: () => void;
}

export function CustomerFields({
  form,
  returning,
  onPick,
  onUseLastRx,
}: CustomerFieldsProps) {
  const { register, control } = form;
  // useFormState (not form.formState) so this memoised child re-renders when errors change.
  const { errors } = useFormState({ control });

  return (
    <section
      aria-labelledby="customer-title"
      className="card-surface p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="customer-title" className="text-lg font-semibold">
          Customer
        </h2>
        {returning && (
          <span className="bg-retail-accent text-retail-accent-foreground animate-in fade-in-0 zoom-in-95 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
            <UserRoundCheckIcon className="size-3.5" />
            Returning · last visit {formatDate(returning.lastVisit)}
          </span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone</Label>
          <SuggestInput<CustomerMatch>
            id="phone"
            type="tel"
            inputMode="tel"
            placeholder="0300 1234567"
            autoFocus
            minChars={4}
            aria-invalid={!!errors.phone || undefined}
            {...register("phone")}
            fetchSuggestions={findCustomersByPhone}
            getKey={(c) => c.id}
            onPick={onPick}
            renderSuggestion={(c) => (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="font-retail-mono text-retail-muted-foreground text-xs">
                    {c.phone}
                  </p>
                </div>
                {c.lastVisit && (
                  <span className="text-retail-muted-foreground shrink-0 text-xs">
                    {formatDate(c.lastVisit, true)}
                  </span>
                )}
              </div>
            )}
          />
          {errors.phone && (
            <p className="text-retail-destructive text-sm">
              {errors.phone.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            autoComplete="off"
            aria-invalid={!!errors.name || undefined}
            {...register("name")}
          />
          {errors.name && (
            <p className="text-retail-destructive text-sm">
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="address">
            Address{" "}
            <span className="text-retail-muted-foreground font-normal">
              (optional)
            </span>
          </Label>
          <Input id="address" autoComplete="off" {...register("address")} />
        </div>
      </div>

      {returning?.lastRx && (
        <button
          type="button"
          onClick={onUseLastRx}
          className="rounded-retail-lg border-retail-ring/40 bg-retail-accent/50 text-retail-accent-foreground hover:bg-retail-accent mt-4 inline-flex items-center gap-2 border border-dashed px-3 py-2 text-sm font-medium transition-colors"
        >
          <HistoryIcon className="size-4" />
          Use last prescription ({formatDate(returning.lastVisit)})
        </button>
      )}
    </section>
  );
}
