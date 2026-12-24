import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/retail/lib/utils";

interface DashboardPanelProps {
  headingId: string;
  title: ReactNode;
  description?: string;
  icon?: LucideIcon;
  iconClassName?: string;
  /** Link or control shown at the top right of the header. */
  action?: ReactNode;
  /** Set false when the body (such as a list) should sit flush with the edges. */
  padded?: boolean;
  children: ReactNode;
}

/** Shared card shell for dashboard sections: consistent header, spacing and surface. */
export function DashboardPanel({
  headingId,
  title,
  description,
  icon: Icon,
  iconClassName,
  action,
  padded = true,
  children,
}: DashboardPanelProps) {
  return (
    <section
      aria-labelledby={headingId}
      className="card-surface overflow-hidden"
    >
      <header
        className={cn(
          "flex items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6",
          padded ? "pb-4" : "pb-3",
        )}
      >
        <div className="min-w-0">
          <h2
            id={headingId}
            className="flex items-center gap-2 text-lg font-semibold"
          >
            {Icon && (
              <Icon
                className={cn("size-4 shrink-0", iconClassName)}
                aria-hidden
              />
            )}
            {title}
          </h2>
          {description && (
            <p className="text-retail-muted-foreground mt-0.5 text-sm">
              {description}
            </p>
          )}
        </div>
        {action}
      </header>
      <div className={padded ? "px-5 pb-5 sm:px-6 sm:pb-6" : undefined}>
        {children}
      </div>
    </section>
  );
}
