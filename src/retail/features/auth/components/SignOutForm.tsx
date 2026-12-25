"use client";

import { useRef } from "react";

import { listOutbox } from "@/retail/features/offline/outbox";
import { clearShopVault } from "@/retail/lib/offline/vault";

import type { FormEvent, ReactNode } from "react";

interface SignOutFormProps {
  action: () => Promise<void>;
  className?: string;
  children: ReactNode;
}

function unsentMessage(count: number): string {
  const changes =
    count === 1
      ? "1 change on this device has"
      : `${count} changes on this device have`;
  return `${changes} not been sent to the shop yet. Signing out deletes them from this device. Sign out anyway?`;
}

/**
 * Sign-out form that also deletes the offline copy and any unsent changes on this
 * device. Unsent changes would be lost, so the person confirms first. The copy is
 * encrypted, and its key lives in the same store, so clearing it leaves nothing readable.
 */
export function SignOutForm({ action, className, children }: SignOutFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    // The second submit comes from requestSubmit below, after the person has confirmed.
    if (confirmed.current) {
      confirmed.current = false;
      void clearShopVault();
      return;
    }

    event.preventDefault();
    const unsent = (await listOutbox()).length;
    if (unsent > 0 && !window.confirm(unsentMessage(unsent))) return;

    confirmed.current = true;
    formRef.current?.requestSubmit();
  }

  return (
    <form
      ref={formRef}
      action={action}
      className={className}
      onSubmit={(event) => void handleSubmit(event)}
    >
      {children}
    </form>
  );
}
