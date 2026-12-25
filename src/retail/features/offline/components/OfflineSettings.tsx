import type { OfflineShop } from "@/retail/features/offline/types";

export function OfflineSettings({ shop }: { shop: OfflineShop }) {
  const { settings } = shop.snapshot;
  const fields: [string, string | null][] = [
    ["Shop name", settings.shop_name],
    ["Tagline", settings.tagline],
    ["Phone", settings.phone],
    ["Email", settings.email],
    ["Address", settings.address],
    ["Currency", settings.currency],
    ["Timezone", settings.timezone],
    ["Delivery days", String(settings.delivery_days)],
    ["Invoice note", settings.invoice_note],
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-retail-heading text-3xl font-bold">
          Shop settings
        </h1>
        <p className="text-retail-muted-foreground mt-1 text-sm">
          Read-only here. Change settings in the app when online.
        </p>
      </div>
      <dl className="card-surface divide-y">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-4 px-5 py-3 text-sm"
          >
            <dt className="text-retail-muted-foreground">{label}</dt>
            <dd className="break-words">{value || "Not set"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
