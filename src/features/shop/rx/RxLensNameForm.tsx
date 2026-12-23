"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { inputClass } from "@/components/ui/field";
import {
  renameRxLensAction,
  type RxLensState,
} from "@/features/shop/rx/lens-actions";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="text-accent-700 hover:bg-accent-50 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-60"
    >
      {pending ? "Saving…" : "Save"}
    </button>
  );
}

/** Edits one saved RX lens description in place. */
export function RxLensNameForm({ id, name }: { id: string; name: string }) {
  const [state, formAction] = useActionState<RxLensState, FormData>(
    renameRxLensAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`rx-lens-${id}`} className="sr-only">
        Lens description
      </label>
      <input
        id={`rx-lens-${id}`}
        name="name"
        defaultValue={name}
        maxLength={120}
        autoComplete="off"
        className={`${inputClass} min-w-0 flex-1`}
      />
      <SaveButton />
      {state.error && (
        <p
          role="alert"
          className="flex w-full items-center gap-1.5 text-sm text-amber-700"
        >
          <AlertCircle className="size-4" aria-hidden />
          {state.error}
        </p>
      )}
      {state.saved && !state.error && (
        <p
          role="status"
          className="text-navy-500 flex w-full items-center gap-1.5 text-sm"
        >
          <CheckCircle2 className="size-4" aria-hidden />
          Saved. New orders will suggest the new wording.
        </p>
      )}
    </form>
  );
}
