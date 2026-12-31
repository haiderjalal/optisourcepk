"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import {
  hasSeenNewYearOffer,
  isNewYearOfferActive,
  markNewYearOfferSeen,
} from "@/features/first-order/new-year-offer";

const FIRST_ORDER_HREF = "/first-order";

/**
 * A New Year popup offering 50% off the first order. It opens once per tab
 * session while the offer runs, and its button takes the visitor straight to
 * the first-order form.
 */
export function NewYearOffer() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const active = isNewYearOfferActive();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!active || !dialog || hasSeenNewYearOffer(window.sessionStorage)) return;

    markNewYearOfferSeen(window.sessionStorage);
    dialog.showModal();
  }, [active]);

  if (!active) return null;

  function close() {
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="new-year-offer-title"
      aria-describedby="new-year-offer-body"
      className="shadow-lift-lg m-auto w-[min(92vw,26rem)] rounded-3xl bg-white p-0 text-left backdrop:bg-navy-900/50"
    >
      <div className="px-7 pt-8 pb-7 text-center">
        <p className="eyebrow text-accent-600">Happy New Year</p>
        <h2 id="new-year-offer-title" className="mt-3 text-2xl font-bold">
          50% off your first order
        </h2>
        <p id="new-year-offer-body" className="text-navy-500 mt-3 text-sm">
          Start the new year with OptiSource PK. Half off your entire first
          order when you send us your details and prescription.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href={FIRST_ORDER_HREF}
            onClick={close}
            className="bg-accent-600 hover:bg-accent-700 inline-flex h-11 items-center justify-center rounded-lg px-5 text-sm font-medium text-white transition-colors"
          >
            Claim my 50% off
          </Link>
          <button
            type="button"
            onClick={close}
            className="text-navy-600 hover:bg-mist-100 inline-flex h-11 items-center justify-center rounded-lg px-5 text-sm font-medium transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>
    </dialog>
  );
}
