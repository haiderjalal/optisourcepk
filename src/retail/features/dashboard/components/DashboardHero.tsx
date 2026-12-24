import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";

import {
  QUICK_ACTIONS,
  type QuickAction,
} from "@/retail/features/dashboard/quickActions";
import { cn } from "@/retail/lib/utils";

interface DashboardHeroProps {
  greeting: string;
  dateLabel: string;
  shopName: string;
}

/** Brand banner with the day's greeting and the shop's quick actions. */
export function DashboardHero({
  greeting,
  dateLabel,
  shopName,
}: DashboardHeroProps) {
  return (
    <section
      aria-label="Welcome"
      className="bg-retail-primary text-retail-primary-foreground rounded-retail-3xl relative isolate overflow-hidden p-6 shadow-[0_24px_48px_-28px_rgba(15,27,45,0.6)] sm:p-8"
    >
      <span
        aria-hidden
        className="drift bg-retail-coat-green/35 pointer-events-none absolute -top-20 -right-16 -z-10 size-72 rounded-full blur-3xl"
      />
      <span
        aria-hidden
        className="drift bg-retail-coat-violet/40 pointer-events-none absolute -bottom-24 left-1/4 -z-10 size-80 rounded-full blur-3xl [animation-delay:-6s]"
      />

      <div className="stagger">
        <p className="text-sm font-medium text-white/70">
          {shopName} · {dateLabel}
        </p>
        <h1 className="mt-1 text-3xl font-bold text-white sm:text-4xl">
          {greeting}
        </h1>
      </div>

      <nav
        aria-label="Quick actions"
        className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {QUICK_ACTIONS.map((action) => (
          <QuickActionChip key={action.href} action={action} />
        ))}
      </nav>
    </section>
  );
}

function QuickActionChip({ action }: { action: QuickAction }) {
  const { href, label, hint, icon: Icon, primary } = action;
  return (
    <Link
      href={href}
      className={cn(
        "group rounded-retail-2xl flex items-center gap-3 border p-3.5 transition-[background-color,transform] duration-300 ease-out active:scale-[0.98] sm:p-4",
        "focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:outline-none",
        primary
          ? "text-retail-primary border-transparent bg-white hover:bg-white/90"
          : "border-white/15 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20",
      )}
    >
      <span
        className={cn(
          "rounded-retail-xl grid size-10 shrink-0 place-items-center transition-transform duration-300 group-hover:-rotate-6",
          primary ? "bg-retail-primary text-white" : "bg-white/15",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.95rem] font-semibold">
          {label}
        </span>
        <span
          className={cn(
            "hidden truncate text-xs sm:block",
            primary ? "text-retail-primary/70" : "text-white/70",
          )}
        >
          {hint}
        </span>
      </span>
      <ArrowRightIcon className="size-4 shrink-0 opacity-60 transition-transform duration-300 group-hover:translate-x-0.5" />
    </Link>
  );
}
