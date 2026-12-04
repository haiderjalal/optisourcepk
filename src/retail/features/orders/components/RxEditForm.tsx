"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import { Button } from "@/retail/components/ui/button";
import { updateOrderRx } from "@/retail/features/orders/actions";
import { RxCard } from "@/retail/features/orders/components/RxCard";
import type {
  OrderFormValues,
  OrderInput,
} from "@/retail/lib/validations/order.schema";
import type { Rx, RxEye, RxSource } from "@/retail/types/domain";

const RX_KEYS = ["sph", "cyl", "axis", "add", "prism", "pd", "hd"] as const;

function eyeToForm(
  eye: RxEye | undefined,
): Record<(typeof RX_KEYS)[number], string> {
  return Object.fromEntries(
    RX_KEYS.map((key) => [key, eye?.[key] == null ? "" : String(eye[key])]),
  ) as Record<(typeof RX_KEYS)[number], string>;
}

/** Edits the prescription on a saved order. Only the prescription fields are validated and saved. */
export function RxEditForm({
  orderId,
  rxSource,
  rx,
  prescribedBy,
  checkedBy,
}: {
  orderId: string;
  rxSource: RxSource;
  rx: Rx | null;
  prescribedBy: string | null;
  checkedBy: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const form = useForm<OrderFormValues, unknown, OrderInput>({
    defaultValues: {
      rx_source: rxSource,
      rx: { r: eyeToForm(rx?.r), l: eyeToForm(rx?.l) },
      prescribed_by: prescribedBy ?? "",
      checked_by: checkedBy ?? "",
    },
  });

  const save = () =>
    start(async () => {
      const values = form.getValues();
      const result = await updateOrderRx({
        order_id: orderId,
        rx_source: values.rx_source,
        rx: values.rx,
        prescribed_by: values.prescribed_by,
        checked_by: values.checked_by,
      });
      setMessage(result.message ?? null);
      if (result.ok) router.refresh();
    });

  return (
    <div className="space-y-6">
      <RxCard form={form} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save prescription"}
        </Button>
        {message && (
          <p className="text-retail-muted-foreground text-sm" role="status">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
