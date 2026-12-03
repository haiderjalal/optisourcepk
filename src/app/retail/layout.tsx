import type { Metadata } from "next";
import Link from "next/link";
import { requireRetailUser } from "@/server/retail/dal";
import { signOut } from "@/features/shop/auth/actions";

export const metadata: Metadata = {
  title: { default: "Retail", template: "%s · Retail" },
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Shell for the retail shop. Same owner login as `/shop`; the data it reads
 * comes from the `retail` schema.
 */
export default async function RetailLayout({
  children,
}: LayoutProps<"/retail">) {
  const { user } = await requireRetailUser();

  return (
    <div className="min-h-svh bg-mist-50">
      <header className="bg-navy-900 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Link href="/retail" className="font-semibold">
            Retail shop
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-silver-400 hidden truncate sm:block">
              {user.email}
            </span>
            <form action={signOut}>
              <button
                type="submit"
                className="hover:text-accent-300 font-medium"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="px-4 py-8">{children}</main>
    </div>
  );
}
