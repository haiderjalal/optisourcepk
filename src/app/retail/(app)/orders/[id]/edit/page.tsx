import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { PageHeader } from "@/retail/components/shared/PageHeader";
import { OrderForm } from "@/retail/features/orders/components/OrderForm";
import { orderToFormValues } from "@/retail/features/orders/orderFormValues";
import {
  getCustomerForNewOrder,
  getOrder,
} from "@/retail/features/orders/queries";
import { getSettings } from "@/retail/features/settings/queries";
import { todayIn } from "@/retail/lib/format";

export const metadata: Metadata = { title: "Edit order" };

export default async function EditOrderPage({
  params,
}: PageProps<"/retail/orders/[id]/edit">) {
  const { id } = await params;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) notFound();

  const order = await getOrder(parsed.data);
  if (!order) notFound();
  if (order.status === "cancelled") redirect(`/retail/orders/${order.id}`);

  const [settings, customer] = await Promise.all([
    getSettings(),
    getCustomerForNewOrder(order.customer.id),
  ]);

  return (
    <>
      <PageHeader
        eyebrow={`Order #${order.order_no}`}
        title="Edit order"
        description="Change anything on this order. Items and prices lock once it is delivered."
      />
      <OrderForm
        currency={settings.currency}
        today={todayIn(settings.timezone)}
        deliveryDays={settings.delivery_days}
        initialCustomer={customer}
        edit={{ orderId: order.id, values: orderToFormValues(order) }}
      />
    </>
  );
}
