import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { RxEditForm } from "@/retail/features/orders/components/RxEditForm";
import { getOrder } from "@/retail/features/orders/queries";

export const metadata: Metadata = { title: "Edit prescription" };

export default async function EditPrescriptionPage({
  params,
}: PageProps<"/retail/orders/[id]/rx">) {
  const { id } = await params;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) notFound();

  const order = await getOrder(parsed.data);
  if (!order) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-retail-muted-foreground text-sm">
            Order #{order.order_no}
          </p>
          <h1 className="mt-1 text-2xl font-bold">Edit prescription</h1>
        </div>
        <Link
          href={`/retail/orders/${order.id}`}
          className="text-accent-600 text-sm font-medium"
        >
          Back to order
        </Link>
      </div>
      <RxEditForm
        orderId={order.id}
        rxSource={order.rx_source}
        rx={order.rx}
        prescribedBy={order.prescribed_by}
        checkedBy={order.checked_by}
      />
    </div>
  );
}
