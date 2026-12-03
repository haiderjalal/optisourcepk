/** One headline figure on the retail dashboard. */
export function RetailMetric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-black/5">
      <p className="text-navy-500 text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <p className="mt-2 text-xl font-bold tabular-nums">{value}</p>
      {detail && <p className="text-navy-500 mt-1 text-xs">{detail}</p>}
    </div>
  );
}
