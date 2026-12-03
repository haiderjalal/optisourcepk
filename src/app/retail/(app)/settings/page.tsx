import type { Metadata } from "next";

import { PageHeader } from "@/retail/components/shared/PageHeader";
import { SettingsForm } from "@/retail/features/settings/components/SettingsForm";
import { getSettings } from "@/retail/features/settings/queries";
import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const [settings, { data: isOwner, error }] = await Promise.all([getSettings(), supabase.rpc("is_owner")]);
  if (error) logger.error("Owner check failed", { code: error.code });

  return (
    <>
      <PageHeader title="Settings" description="Your shop's name, logo and invoice details. Changes apply everywhere at once." />
      <SettingsForm settings={settings} readOnly={isOwner !== true} />
    </>
  );
}
