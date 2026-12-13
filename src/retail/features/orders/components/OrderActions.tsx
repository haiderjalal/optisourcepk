"use client";

import { useState, useTransition } from "react";
import {
  BanIcon,
  CheckCheckIcon,
  FlaskConicalIcon,
  Loader2Icon,
  MessageCircleIcon,
  PackageCheckIcon,
  Trash2Icon,
  WalletIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Segmented } from "@/retail/components/shared/Segmented";
import { Button, buttonVariants } from "@/retail/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/retail/components/ui/dialog";
import { Input } from "@/retail/components/ui/input";
import { Label } from "@/retail/components/ui/label";
import { PAYMENT_METHODS } from "@/retail/constants/app";
import {
  addPayment,
  deleteOrder,
  deliverOrder,
  setOrderStatus,
} from "@/retail/features/orders/actions";
import { formatMoney } from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

import type {
  ActionResult,
  LensSource,
  OrderStatus,
  PaymentMethod,
} from "@/retail/types/domain";

const METHOD_OPTIONS = Object.entries(PAYMENT_METHODS).map(
  ([value, label]) => ({ value: value as PaymentMethod, label }),
);

interface OrderActionsProps {
  orderId: string;
  status: OrderStatus;
  lensSource: LensSource;
  balance: number;
  /** Any payment on the order. Once money is recorded the order can only be cancelled. */
  hasPayments: boolean;
  currency: string;
  /** wa.me link carrying the "your glasses are ready" message. */
  readyWhatsAppLink: string;
  customerName: string;
}

type Dialogs =
  "deliver" | "payment" | "cancel" | "delete" | "ready-notify" | null;

export function OrderActions({
  orderId,
  status,
  lensSource,
  balance,
  hasPayments,
  currency,
  readyWhatsAppLink,
  customerName,
}: OrderActionsProps) {
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState(String(balance));
  const [pending, start] = useTransition();
  const money = (n: number) => formatMoney(n, currency);

  const run = (
    action: () => Promise<ActionResult<unknown>>,
    success?: string,
    then: Dialogs = null,
  ) =>
    start(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(success ?? result.message);
        setDialog(then);
      } else {
        toast.error(result.message);
      }
    });

  const open = status !== "delivered" && status !== "cancelled";
  const next =
    status === "pending" && lensSource === "lab"
      ? {
          label: "Sent to lab",
          icon: FlaskConicalIcon,
          onClick: () =>
            run(
              () => setOrderStatus(orderId, "at_lab"),
              "Marked as at the lab.",
            ),
        }
      : status === "pending" || status === "at_lab"
        ? {
            label:
              status === "at_lab" ? "Back from lab — mark ready" : "Mark ready",
            icon: PackageCheckIcon,
            onClick: () =>
              run(
                () => setOrderStatus(orderId, "ready"),
                "Marked ready for pickup.",
                // Offer the WhatsApp message straight away.
                "ready-notify",
              ),
          }
        : status === "ready"
          ? {
              label:
                balance > 0
                  ? `Deliver · collect ${money(balance)}`
                  : "Mark delivered",
              icon: CheckCheckIcon,
              onClick: () => setDialog("deliver"),
            }
          : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {next && (
        <Button
          size="lg"
          onClick={next.onClick}
          disabled={pending}
          className="glint rounded-retail-xl"
        >
          {pending && dialog === null ? (
            <Loader2Icon className="animate-spin" />
          ) : (
            <next.icon />
          )}
          {next.label}
        </Button>
      )}
      {status !== "ready" && open && (
        <Button
          size="lg"
          variant="outline"
          onClick={() => setDialog("deliver")}
          disabled={pending}
          className="rounded-retail-xl"
        >
          <CheckCheckIcon /> Deliver now
        </Button>
      )}
      {balance > 0 && status !== "cancelled" && (
        <Button
          size="lg"
          variant="outline"
          disabled={pending}
          className="rounded-retail-xl"
          onClick={() => {
            setAmount(String(balance));
            setDialog("payment");
          }}
        >
          <WalletIcon /> Receive payment
        </Button>
      )}
      {open && (
        <Button
          variant="ghost"
          onClick={() => setDialog("cancel")}
          disabled={pending}
          className="text-retail-muted-foreground hover:text-retail-destructive"
        >
          <BanIcon /> Cancel order
        </Button>
      )}
      {status !== "delivered" && !hasPayments && (
        <Button
          variant="ghost"
          onClick={() => setDialog("delete")}
          disabled={pending}
          className="text-retail-muted-foreground hover:text-retail-destructive"
        >
          <Trash2Icon /> Delete order
        </Button>
      )}

      <Dialog
        open={dialog === "deliver"}
        onOpenChange={(o) => setDialog(o ? "deliver" : null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hand over the order</DialogTitle>
            <DialogDescription>
              {balance > 0
                ? `${money(balance)} is still due. It will be recorded as paid now.`
                : "Everything is paid."}
            </DialogDescription>
          </DialogHeader>
          {balance > 0 && (
            <Segmented
              label="Payment method"
              value={method}
              onChange={setMethod}
              options={METHOD_OPTIONS}
            />
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Not yet
            </DialogClose>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => deliverOrder(orderId, method),
                  "Delivered. Order complete.",
                )
              }
            >
              {pending && <Loader2Icon className="animate-spin" />}
              {balance > 0
                ? `Collect ${money(balance)} & deliver`
                : "Mark delivered"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "ready-notify"}
        onOpenChange={(o) => setDialog(o ? "ready-notify" : null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Let {customerName} know?</DialogTitle>
            <DialogDescription>
              The order is ready for pickup. Send the customer a WhatsApp
              message saying their glasses are ready, with the shop&apos;s
              website and review link.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Not now
            </DialogClose>
            <a
              href={readyWhatsAppLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setDialog(null)}
              className={cn(buttonVariants(), "glint")}
            >
              <MessageCircleIcon /> Send on WhatsApp
            </a>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "payment"}
        onOpenChange={(o) => setDialog(o ? "payment" : null)}
      >
        <DialogContent className="sm:max-w-md">
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => addPayment({ order_id: orderId, amount, method }),
                "Payment recorded.",
              );
            }}
          >
            <DialogHeader>
              <DialogTitle>Receive payment</DialogTitle>
              <DialogDescription>
                Balance due: {money(balance)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="payment-amount">Amount</Label>
              <Input
                id="payment-amount"
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-retail-heading h-12 text-right text-xl font-bold"
              />
            </div>
            <Segmented
              label="Payment method"
              value={method}
              onChange={setMethod}
              options={METHOD_OPTIONS}
            />
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>
                Close
              </DialogClose>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2Icon className="animate-spin" />}
                Save payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "cancel"}
        onOpenChange={(o) => setDialog(o ? "cancel" : null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel this order?</DialogTitle>
            <DialogDescription>
              Items taken from stock go back into stock. Payments already
              received stay on record. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Keep order
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                run(
                  () => setOrderStatus(orderId, "cancelled"),
                  "Order cancelled.",
                )
              }
            >
              {pending && <Loader2Icon className="animate-spin" />}
              Cancel order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "delete"}
        onOpenChange={(o) => setDialog(o ? "delete" : null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this order?</DialogTitle>
            <DialogDescription>
              The order and its lines are removed permanently. Items taken from
              stock go back into stock. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Keep order
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => run(() => deleteOrder(orderId), "Order deleted.")}
            >
              {pending && <Loader2Icon className="animate-spin" />}
              Delete order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
