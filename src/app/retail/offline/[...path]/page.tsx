import type { Metadata } from "next";

import { OfflineViewer } from "@/retail/features/offline/components/OfflineViewer";

export const metadata: Metadata = { title: "Offline copy" };

/** Deeper offline addresses (orders/<id>, customers/<id>, …) render the same viewer. */
export default function OfflineSectionPage() {
  return <OfflineViewer />;
}
