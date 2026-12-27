"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, type ComponentProps, useEffect, useState } from "react";

/**
 * How long the search waits after the last keystroke before it asks the
 * server. Short enough to feel live, long enough that typing a word sends one
 * request rather than one per letter.
 */
const SEARCH_DEBOUNCE_MS = 300;

type SearchInputProps = Omit<ComponentProps<"input">, "type" | "onChange" | "value"> & {
  /** The URL parameter this input writes, for example `q`. */
  name: string;
  defaultValue: string;
};

/**
 * A search box that keeps its query in the URL, as the back-office lists do,
 * and applies it after a short pause. The list is re-rendered on the server;
 * this component only decides when to ask.
 *
 * Pressing Enter still submits the surrounding GET form, so the box works
 * without waiting for the pause.
 */
export function DebouncedSearchInput({ name, defaultValue, ...inputProps }: SearchInputProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(defaultValue);
  const current = (params.get(name) ?? "").trim();

  useEffect(() => {
    const query = value.trim();
    // The URL already holds this query: nothing to do, and no navigation loop.
    if (query === current) return;

    const timer = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (query) next.set(name, query);
      else next.delete(name);
      // A new search starts from the first page of results.
      next.delete("limit");
      const suffix = next.toString();
      router.replace(suffix ? `${pathname}?${suffix}` : pathname, { scroll: false });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [value, current, name, params, pathname, router]);

  return (
    <input
      {...inputProps}
      type="search"
      name={name}
      value={value}
      onChange={(event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
    />
  );
}
