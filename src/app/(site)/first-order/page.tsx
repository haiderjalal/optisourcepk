import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/PageHeader";
import { FirstOrderForm } from "@/features/first-order/FirstOrderForm";
import { VoiceAssistantButton } from "@/features/voice-assistant/VoiceAssistantButton";
import { CONTACT } from "@/lib/site";

/**
 * The page the printed QR card opens. It is for card holders, so it is not
 * indexed: search engines would only find an offer that is meant for a card.
 */
export const metadata: Metadata = {
  title: "50% Off Your First Order",
  description:
    "Claim 50% off your first order from OptiSource PK. Send your details and prescription, and we will confirm on WhatsApp.",
  alternates: { canonical: "/first-order" },
  robots: { index: false, follow: true },
};

export default function FirstOrderPage() {
  return (
    <>
      <PageHeader
        eyebrow="First-order offer"
        title="50% off your first order."
        lede="Fill in the form with your details and your prescription. Our team will confirm your offer on WhatsApp."
        crumbs={[{ label: "First-order offer" }]}
      />

      <section className="mx-auto max-w-xl space-y-6 px-5 py-12">
        <VoiceAssistantButton
          form="first-order"
          hint="Prefer to speak? Our AI assistant can take your details and prescription by voice."
        />
        <FirstOrderForm />

        <p className="text-navy-500 mt-6 text-center text-sm">
          Prefer to talk? WhatsApp us on{" "}
          <a
            href={CONTACT.whatsappHref}
            className="text-accent-700 font-medium underline underline-offset-4"
          >
            {CONTACT.whatsapp}
          </a>
          .
        </p>
      </section>
    </>
  );
}
