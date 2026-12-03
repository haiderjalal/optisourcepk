"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3Icon,
  BoxesIcon,
  ClipboardListIcon,
  HomeIcon,
  PlusIcon,
  ReceiptIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/retail/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV: NavItem[] = [
  { href: "/retail", label: "Today", icon: HomeIcon },
  { href: "/retail/orders", label: "Orders", icon: ClipboardListIcon },
  { href: "/retail/inventory", label: "Stock", icon: BoxesIcon },
  { href: "/retail/expenses", label: "Expenses", icon: ReceiptIcon },
  { href: "/retail/reports", label: "Reports", icon: BarChart3Icon },
  { href: "/retail/settings", label: "Settings", icon: SettingsIcon },
];

/** Left-to-right order of the app. Moving further along slides the new page in from the right. */
const FLOW = ["/retail", "/retail/orders", "/retail/orders/new", "/retail/inventory", "/retail/expenses", "/retail/reports", "/retail/settings"];

function isActive(pathname: string, href: string): boolean {
  if (href === "/retail") return pathname === "/retail";
  return pathname === href || (pathname.startsWith(`${href}/`) && pathname !== "/retail/orders/new");
}

function currentFlowIndex(pathname: string): number {
  return FLOW.findIndex((href) => isActive(pathname, href));
}

function directionTo(href: string, fromIndex: number): string {
  return FLOW.indexOf(href) > fromIndex ? "nav-forward" : "nav-back";
}

export function SidebarNav() {
  const pathname = usePathname();
  const fromIndex = currentFlowIndex(pathname);
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            transitionTypes={[directionTo(href, fromIndex)]}
            className={cn(
              "group relative flex h-10 items-center gap-3 rounded-retail-xl px-3 text-[0.95rem] font-medium text-retail-muted-foreground transition-colors hover:bg-retail-muted hover:text-retail-foreground",
              active && "bg-retail-muted text-retail-foreground",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "absolute top-2 bottom-2 left-0 w-[3px] rounded-full coating transition-transform duration-300 ease-retail-out",
                active ? "scale-y-100" : "scale-y-0",
              )}
            />
            <Icon className="size-[18px] motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-110" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

const MOBILE = [NAV[0], NAV[1], { href: "/retail/orders/new", label: "New", icon: PlusIcon }, NAV[2], NAV[3], NAV[4]];

export function MobileNav() {
  const pathname = usePathname();
  const fromIndex = currentFlowIndex(pathname);
  return (
    <nav
      aria-label="Main"
      className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t bg-retail-card/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
    >
      {MOBILE.map(({ href, label, icon: Icon }) => {
        const isNew = href === "/retail/orders/new";
        const active = isNew ? pathname === href : isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            transitionTypes={[directionTo(href, fromIndex)]}
            className={cn(
              "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-retail-muted-foreground transition-colors",
              active && "text-retail-foreground",
            )}
          >
            {!isNew && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-0 h-[3px] w-8 rounded-b-full coating transition-transform duration-300 ease-retail-out",
                  active ? "scale-x-100" : "scale-x-0",
                )}
              />
            )}
            <span
              className={cn(
                "grid place-items-center rounded-full transition-transform duration-300 ease-retail-out motion-safe:active:scale-90",
                isNew ? "ring-pulse size-9 bg-retail-primary text-retail-primary-foreground shadow-lg" : "size-6",
                active && !isNew && "-translate-y-0.5 motion-safe:scale-110",
              )}
            >
              <Icon className="size-5" />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
