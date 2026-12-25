"use client";

import type { ReactNode } from "react";

import { clearShopVault } from "@/retail/lib/offline/vault";

interface SignOutFormProps {
  action: () => Promise<void>;
  className?: string;
  children: ReactNode;
}

/**
 * Sign-out form that also deletes the offline copy on this device. The copy is
 * encrypted, and its key lives in the same store, so clearing it leaves nothing
 * readable behind even on a shared computer.
 */
export function SignOutForm({ action, className, children }: SignOutFormProps) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={() => {
        void clearShopVault();
      }}
    >
      {children}
    </form>
  );
}
