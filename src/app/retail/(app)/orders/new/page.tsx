import type { Metadata } from "next";
import { z } from "zod";

import { PageHeader } from "@/retail/components/shared/PageHeader";
import { OrderForm } from "@/retail/features/orders/components/OrderForm";
import { getCustomerForNewOrder } from "@/retail/features/orders/queries";
import { getSettings } from "@/retail/features/settings/queries";
import { todayIn } from "@/retail/lib/format";

export const metadata: Metadata = { title: "New order" };

export default async function NewOrderPage({
  searchParams,
}: PageProps<"/retail/orders/new">) {
  const { customer } = await searchParams;
  const customerId = z.uuid().safeParse(customer);
  const [settings, initialCustomer] = await Promise.all([
    getSettings(),
    customerId.success ? getCustomerForNewOrder(customerId.data) : null,
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Counter"
        title="New order"
        description="Phone first — returning customers fill themselves in."
      />
      <OrderForm
        currency={settings.currency}
        today={todayIn(settings.timezone)}
        deliveryDays={settings.delivery_days}
        initialCustomer={initialCustomer}
      />
    </>
  );
}
