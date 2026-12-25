import type { Metadata } from "next";

import { OfflineViewer } from "@/retail/features/offline/components/OfflineViewer";

export const metadata: Metadata = { title: "Offline copy" };

/**
 * Read-only shop viewer for when the device has no connection. Each offline
 * section (orders, stock, …) is served by the same page; the viewer picks the
 * section from the address.
 */
export default function OfflinePage() {
  return <OfflineViewer />;
}
