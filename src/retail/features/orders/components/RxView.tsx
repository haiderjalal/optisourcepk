import { AxisDial } from "@/retail/components/shared/AxisDial";
import { formatRx } from "@/retail/lib/format";

import type { Rx, RxEye } from "@/retail/types/domain";

const COLUMNS: { key: keyof RxEye; label: string }[] = [
  { key: "sph", label: "SPH" },
  { key: "cyl", label: "CYL" },
  { key: "axis", label: "AXIS" },
  { key: "add", label: "ADD" },
  { key: "prism", label: "PRISM" },
  { key: "pd", label: "PD" },
  { key: "hd", label: "HD" },
];

function cell(eye: RxEye, key: keyof RxEye): string {
  const value = eye[key];
  if (value === null || value === "") return "—";
  if (key === "sph" || key === "cyl" || key === "add")
    return formatRx(value as number);
  if (key === "axis") return `${value}°`;
  return String(value);
}

/** Read-only prescription, laid out like the card staff fill in. */
export function RxView({ rx }: { rx: Rx }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="font-retail-mono text-retail-muted-foreground text-left text-[11px] tracking-wider">
            <th className="w-10 pb-2" />
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" className="pb-2 font-semibold">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-retail-mono">
          {(["r", "l"] as const).map((eye) => (
            <tr key={eye} className="border-t">
              <th scope="row" className="py-2">
                <span className="border-retail-foreground/80 font-retail-heading grid size-8 place-items-center rounded-full border-2 text-xs font-bold">
                  {eye.toUpperCase()}
                </span>
              </th>
              {COLUMNS.map((c) => (
                <td key={c.key} className="py-2">
                  {c.key === "axis" ? (
                    <span className="flex items-center gap-1.5">
                      {cell(rx[eye], c.key)}
                      {rx[eye].axis !== null && (
                        <AxisDial axis={rx[eye].axis} className="h-5 w-9" />
                      )}
                    </span>
                  ) : (
                    cell(rx[eye], c.key)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
