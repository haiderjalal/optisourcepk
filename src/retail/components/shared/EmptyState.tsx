import type { ReactNode } from "react";

import { OptiSourceMark } from "@/retail/components/shared/OptiSourceMark";

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <OptiSourceMark className="float mb-1 h-8 w-16 opacity-40 grayscale" />
      <p className="font-retail-heading text-lg font-semibold">{title}</p>
      {children && <div className="text-sm text-retail-muted-foreground">{children}</div>}
    </div>
  );
}
