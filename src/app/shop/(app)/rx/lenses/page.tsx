import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Glasses, Search } from "lucide-react";
import { requireUser } from "@/server/shop/dal";
import { listRxLensDescriptions } from "@/services/shop/product.service";
import { removeRxLensAction } from "@/features/shop/rx/lens-actions";
import { RxLensNameForm } from "@/features/shop/rx/RxLensNameForm";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { inputClass } from "@/components/ui/field";
import { ShowMore } from "@/components/ui/show-more";
import { listLimit } from "@/lib/list-pagination";
import { DebouncedSearchInput } from "@/components/shared/DebouncedSearchInput";

export const metadata: Metadata = { title: "RX lens descriptions" };

export default async function RxLensesPage({
  searchParams,
}: PageProps<"/shop/rx/lenses">) {
  await requireUser();

  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : undefined;
  const limit = listLimit(params.limit);
  const lenses = await listRxLensDescriptions(q, limit + 1);
  const hasMore = lenses.length > limit;
  const visible = lenses.slice(0, limit);

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href="/shop/rx"
        className="text-navy-500 hover:text-navy-700 mb-4 inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden />
        RX orders
      </Link>

      <div className="mb-6">
        <p className="eyebrow text-accent-600">Trade</p>
        <h1 className="mt-2 text-2xl font-bold">RX lens descriptions</h1>
        <p className="text-navy-500 mt-2 max-w-2xl text-sm">
          These are the descriptions offered when you type an RX order. Rename
          one to correct its wording. Remove one to stop it being suggested.
          Orders already saved keep the wording they were given.
        </p>
      </div>

      <form className="mb-5 flex gap-2" role="search">
        <div className="relative min-w-0 flex-1">
          <Search
            className="text-navy-300 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <DebouncedSearchInput
            name="q"
            defaultValue={q ?? ""}
            placeholder="Brand, index or coating"
            aria-label="Search lens descriptions"
            className={`${inputClass} pl-9`}
          />
        </div>
        <button
          type="submit"
          className="text-navy-600 rounded-lg border border-mist-300 bg-white px-4 text-sm font-medium transition-colors hover:bg-mist-100"
        >
          Search
        </button>
      </form>

      {lenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-mist-300 bg-white/60 px-6 py-16 text-center">
          <Glasses className="text-navy-300 mx-auto size-8" aria-hidden />
          <h2 className="mt-4 font-semibold">
            {q ? "No descriptions matched." : "No saved descriptions yet."}
          </h2>
          <p className="text-navy-500 mx-auto mt-2 max-w-sm text-sm">
            {q
              ? "Try part of the description."
              : "A description typed on an RX order is saved here the first time it is used."}
          </p>
        </div>
      ) : (
        <div className="shadow-lift overflow-hidden rounded-2xl bg-white">
          <table className="w-full text-sm">
            <caption className="sr-only">Saved RX lens descriptions</caption>
            <thead>
              <tr className="text-navy-500 bg-mist-100 text-left">
                <th scope="col" className="px-4 py-3 font-medium">
                  Description
                </th>
                <th scope="col" className="w-20 px-4 py-3">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((lens) => (
                <tr
                  key={lens.id}
                  className="border-t border-mist-200 align-top"
                >
                  <td className="px-4 py-3">
                    <RxLensNameForm id={lens.id} name={lens.name} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <ConfirmButton
                      action={removeRxLensAction}
                      id={lens.id}
                      name={lens.name}
                      kind="delete"
                      question="Remove this from suggestions?"
                      confirmLabel="Remove"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ShowMore
            pathname="/shop/rx/lenses"
            searchParams={params}
            current={limit}
            hasMore={hasMore}
            noun="descriptions"
          />
        </div>
      )}
    </div>
  );
}
