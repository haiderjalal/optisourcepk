"use client";

import { useState, useTransition } from "react";
import { CheckIcon, Loader2Icon, MessageCircleIcon } from "lucide-react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/retail/components/ui/button";
import { markFollowUpSent } from "@/retail/features/orders/actions";
import { cn } from "@/retail/lib/utils";

interface FollowUpActionsProps {
  orderId: string;
  /** wa.me link carrying the follow-up message. */
  whatsappLink: string;
  /** Show the "Skip" button, which records the follow-up without sending it. */
  allowSkip?: boolean;
  size?: "default" | "lg";
}

/**
 * Sends the after-delivery follow-up on WhatsApp and records it, so the order
 * leaves the due list until the next follow-up falls due.
 *
 * The result shows at once, before the server answers. If the server refuses,
 * it is taken back and the reason is shown. A second press does not record again.
 */
export function FollowUpActions({
  orderId,
  whatsappLink,
  allowSkip = true,
  size = "lg",
}: FollowUpActionsProps) {
  const [pending, start] = useTransition();
  const [recorded, setRecorded] = useState<string | null>(null);

  const record = (message: string) => {
    if (recorded) return;
    setRecorded(message);
    start(async () => {
      const result = await markFollowUpSent(orderId);
      if (result.ok) {
        toast.success(message);
      } else {
        setRecorded(null);
        toast.error(result.message);
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={whatsappLink}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => record("Follow-up sent.")}
        className={cn(
          buttonVariants({ size }),
          size === "lg" && "glint rounded-retail-xl",
        )}
      >
        <MessageCircleIcon /> Send follow-up on WhatsApp
      </a>
      {recorded ? (
        <span
          role="status"
          className="text-retail-success inline-flex items-center gap-1.5 text-sm font-semibold"
        >
          <CheckIcon className="size-4" aria-hidden />
          {recorded}
        </span>
      ) : (
        allowSkip && (
          <Button
            variant="ghost"
            size={size}
            disabled={pending}
            onClick={() => record("Follow-up skipped.")}
            className="text-retail-muted-foreground"
          >
            {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
            Skip
          </Button>
        )
      )}
    </div>
  );
}
