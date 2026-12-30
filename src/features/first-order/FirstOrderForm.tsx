"use client";

import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { CheckCircle2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { type FirstOrderPayload, firstOrderSchema } from "@/lib/validations/first-order";
import type { ApiResponse } from "@/types/api";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; message: string }
  | { kind: "failed"; message: string };

const EMPTY_VALUES: FirstOrderPayload = {
  name: "",
  address: "",
  whatsapp: "",
  prescription: "",
  company: "",
};

/**
 * The first-order form for the QR card. Client and server share one schema,
 * so a rule checked here is checked again on the server.
 */
export function FirstOrderForm() {
  const formId = useId();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FirstOrderPayload>({
    resolver: zodResolver(firstOrderSchema),
    defaultValues: EMPTY_VALUES,
  });

  async function onSubmit(values: FirstOrderPayload): Promise<void> {
    setStatus({ kind: "sending" });

    try {
      const response = await fetch("/api/first-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = (await response.json()) as ApiResponse;

      if (!body.success) {
        for (const [field, messages] of Object.entries(body.errors ?? {})) {
          const message = messages[0];
          if (message && field in EMPTY_VALUES) {
            setError(field as keyof FirstOrderPayload, { message });
          }
        }
        setStatus({ kind: "failed", message: body.message });
        return;
      }

      setStatus({ kind: "sent", message: body.message });
    } catch {
      setStatus({
        kind: "failed",
        message: "We could not reach the server. Check your connection and try again.",
      });
    }
  }

  if (status.kind === "sent") {
    return (
      <div
        role="status"
        className="border-mist-300 rounded-2xl border bg-white p-6 text-center"
      >
        <span className="motion-safe:animate-confirm mx-auto grid size-14 place-items-center rounded-full bg-emerald-600/10">
          <CheckCircle2 className="size-7 text-emerald-700" aria-hidden />
        </span>
        <p className="text-navy-700 mt-5 text-base font-medium">{status.message}</p>
      </div>
    );
  }

  const sending = status.kind === "sending";

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="border-mist-300 space-y-5 rounded-2xl border bg-white p-6"
    >
      <Field name="name" label="Full name" required errors={errors.name?.message ? [errors.name.message] : undefined}>
        {(props) => (
          <input
            {...props}
            {...register("name")}
            autoComplete="name"
            className={inputClass}
          />
        )}
      </Field>

      <Field
        name="whatsapp"
        label="WhatsApp number"
        hint="The number we will contact you on."
        required
        errors={errors.whatsapp?.message ? [errors.whatsapp.message] : undefined}
      >
        {(props) => (
          <input
            {...props}
            {...register("whatsapp")}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0300 1234567"
            className={inputClass}
          />
        )}
      </Field>

      <Field name="address" label="Delivery address" required errors={errors.address?.message ? [errors.address.message] : undefined}>
        {(props) => (
          <textarea
            {...props}
            {...register("address")}
            rows={3}
            autoComplete="street-address"
            className={inputClass}
          />
        )}
      </Field>

      <Field
        name="prescription"
        label="Your prescription"
        hint="Write SPH, CYL, AXIS and ADD for each eye (R and L), and the PD if you have it. You can also paste it from your prescription slip."
        required
        errors={errors.prescription?.message ? [errors.prescription.message] : undefined}
      >
        {(props) => (
          <textarea
            {...props}
            {...register("prescription")}
            rows={6}
            className={inputClass}
          />
        )}
      </Field>

      {/* Honeypot: hidden from people and screen readers, filled in only by bots. */}
      <div className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor={`${formId}-company`}>Company</label>
        <input
          id={`${formId}-company`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("company")}
        />
      </div>

      {status.kind === "failed" && (
        <p role="alert" className="text-sm text-amber-700">
          {status.message}
        </p>
      )}

      <Button type="submit" disabled={sending} className="w-full">
        {sending ? "Sending…" : "Claim my 50% discount"}
      </Button>
    </form>
  );
}
