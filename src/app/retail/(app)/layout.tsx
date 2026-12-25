import type { ReactNode } from "react";

import { AppShell } from "@/retail/components/layout/AppShell";
import { OptiSourceMark } from "@/retail/components/shared/OptiSourceMark";
import { Button } from "@/retail/components/ui/button";
import { signOut } from "@/retail/features/auth/actions";
import { SignOutForm } from "@/retail/features/auth/components/SignOutForm";
import { getSettings } from "@/retail/features/settings/queries";
import { createClient } from "@/retail/lib/supabase/server";

// Every page here checks the signed-in user and reads the shop's data, so none of it
// can be built ahead of time. Rendering per request also means the Supabase settings
// are read when the site runs, not when it is built.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  // claim_owner() makes the very first account the owner, and reports whether the caller is staff.
  const [{ data: isStaff }, settings] = await Promise.all([
    supabase.rpc("claim_owner"),
    getSettings(),
  ]);

  if (!isStaff) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <div className="card-surface max-w-sm p-8 text-center">
          <OptiSourceMark className="mx-auto mb-4 h-10 w-20" />
          <h1 className="text-2xl font-bold">Waiting for access</h1>
          <p className="text-retail-muted-foreground mt-2 text-sm">
            Your account is created, but the shop owner has not given it access
            yet. Ask them to add you, then sign in again.
          </p>
          <SignOutForm action={signOut} className="mt-6">
            <Button type="submit" variant="outline" className="w-full">
              Sign out
            </Button>
          </SignOutForm>
        </div>
      </main>
    );
  }

  return <AppShell settings={settings}>{children}</AppShell>;
}