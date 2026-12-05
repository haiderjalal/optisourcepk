import type { OrderDetail, RxEye } from "@/retail/types/domain";
import type { OrderFormValues } from "@/retail/lib/validations/order.schema";

export const EMPTY_EYE = {
  sph: "",
  cyl: "",
  axis: "",
  add: "",
  prism: "",
  pd: "",
  hd: "",
};

export function eyeToForm(eye: RxEye | undefined): typeof EMPTY_EYE {
  if (!eye) return { ...EMPTY_EYE };
  const power = (n: number | null) =>
    n === null ? "" : `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
  const plain = (n: number | string | null) => (n === null ? "" : String(n));
  return {
    sph: power(eye.sph),
    cyl: power(eye.cyl),
    axis: plain(eye.axis),
    add: power(eye.add),
    prism: plain(eye.prism),
    pd: plain(eye.pd),
    hd: plain(eye.hd),
  };
}

/** The saved order, laid out as the form expects it, for the edit screen. */
export function orderToFormValues(order: OrderDetail): OrderFormValues {
  const lines = order.items.map((item) => ({
    item_id: item.item_id ?? "",
    description: item.description,
    qty: String(item.qty),
    price: String(item.price),
    cost: String(item.cost),
  }));
  return {
    phone: order.customer.phone,
    name: order.customer.name,
    address: order.customer.address ?? "",
    rx_source: order.rx_source,
    rx: { r: eyeToForm(order.rx?.r), l: eyeToForm(order.rx?.l) },
    prescribed_by: order.prescribed_by ?? "",
    checked_by: order.checked_by ?? "",
    items: lines,
    lens_source: order.lens_source,
    lab_name: order.lab_name ?? "",
    order_date: order.order_date,
    delivery_date: order.delivery_date ?? "",
    discount: order.discount ? String(order.discount) : "",
    advance: "",
    method: "cash",
    remarks: order.remarks ?? "",
  };
}
