import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { LogOutIcon, PlusIcon, SettingsIcon } from "lucide-react";

import { OptiSourceMark } from "@/retail/components/shared/OptiSourceMark";
import { MobileNav, SidebarNav } from "@/retail/components/layout/NavLinks";
import { SearchCommand } from "@/retail/components/layout/SearchCommand";
import { buttonVariants } from "@/retail/components/ui/button";
import { signOut } from "@/retail/features/auth/actions";
import { SignOutForm } from "@/retail/features/auth/components/SignOutForm";
import { cn } from "@/retail/lib/utils";

import type { ShopSettings } from "@/retail/types/domain";

function ShopBrand({
  settings,
  compact = false,
  inverted = false,
}: {
  settings: ShopSettings;
  compact?: boolean;
  /** Use the white mark on the navy sidebar. */
  inverted?: boolean;
}) {
  return (
    <Link href="/retail" className="flex min-w-0 items-center gap-2.5">
      {settings.logo_url ? (
        <Image
          src={settings.logo_url}
          alt=""
          width={36}
          height={36}
          className="rounded-retail-lg size-9 shrink-0 border bg-white object-contain p-0.5"
        />
      ) : (
        <OptiSourceMark
          tone={inverted ? "inverted" : "colour"}
          className="h-6 w-12 shrink-0"
        />
      )}
      {!compact && (
        <span className="font-retail-heading truncate text-[1.05rem] leading-tight font-bold">
          {settings.shop_name}
        </span>
      )}
    </Link>
  );
}

export function AppShell({
  settings,
  children,
}: {
  settings: ShopSettings;
  children: ReactNode;
}) {
  return (
    <div
      className="min-h-dvh lg:grid lg:grid-cols-[252px_1fr]"
      style={{ "--brand": settings.brand_color } as CSSProperties}
    >
      <div className="scroll-progress" aria-hidden />

      <aside className="brand-panel no-print sticky top-0 hidden h-dvh flex-col gap-6 px-4 py-5 lg:flex">
        <div className="relative px-1">
          <ShopBrand settings={settings} inverted />
        </div>
        <Link
          href="/retail/orders/new"
          transitionTypes={["nav-forward"]}
          className={cn(
            buttonVariants({ size: "lg" }),
            "glint rounded-retail-xl text-retail-primary relative w-full justify-between bg-white hover:bg-white/90",
          )}
        >
          <span className="flex items-center gap-2">
            <PlusIcon /> New order
          </span>
          <kbd className="bg-retail-primary/10 font-retail-mono rounded px-1.5 text-[11px]">
            N
          </kbd>
        </Link>
        <div className="relative">
          <SidebarNav />
        </div>
        <SignOutForm action={signOut} className="relative mt-auto">
          <button
            type="submit"
            className="rounded-retail-xl flex h-10 w-full items-center gap-3 px-3 text-sm text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOutIcon className="size-[18px]" /> Sign out
          </button>
        </SignOutForm>
      </aside>

      <div className="min-w-0">
        <header
          className="no-print bg-retail-background/80 sticky top-0 z-30 border-b backdrop-blur-lg"
          style={{ viewTransitionName: "site-header" } as CSSProperties}
        >
          <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-3 px-4 lg:px-8">
            <div className="lg:hidden">
              <ShopBrand settings={settings} compact />
            </div>
            <SearchCommand />
            <Link
              href="/retail/settings"
              aria-label="Settings"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-lg" }),
                "ml-auto lg:hidden",
              )}
            >
              <SettingsIcon />
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-[1320px] px-4 pt-6 pb-28 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>

      <MobileNav />
    </div>
  );
}
