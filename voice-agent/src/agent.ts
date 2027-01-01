import { Agent, dedent, getJobContext, inference, tool } from "@livekit/agents";
import { z } from "zod";

import type { FormKind } from "./form-kinds.ts";

/** The topic the site listens on for a confirmed request. Must match the website. */
export const SUBMITTED_TOPIC = "voice-assistant.submitted";

/**
 * What the assistant says first. Fixed wording, so the opening is the same every
 * time and reads the same as the written brief.
 */
export const GREETINGS: Record<FormKind, string> = {
  "first-order":
    "Hello! Welcome. I'm your AI booking assistant. I'd be happy to help you claim your 50 percent discount on your first order. May I know your name?",
  "trade-inquiry":
    "Hello! Welcome to OptiSource PK. I'm your AI assistant, and I'd be happy to take your trade inquiry. May I know your name?",
};

const FORM_BRIEFS: Record<FormKind, string> = {
  "first-order": dedent`
    The visitor wants 50 percent off their first order. Collect these, one at a time:
    1. Full name (field: name).
    2. WhatsApp number, as digits, for example 0300 1234567 (field: whatsapp).
    3. Delivery address (field: address).
    4. Prescription: for each eye, SPH, CYL, AXIS and ADD, and PD if they know it (field: prescription). Repeat the values back to confirm them.
  `,
  "trade-inquiry": dedent`
    The visitor is a trade customer asking for a quotation. Collect these, one at a time:
    1. Their name (field: contactName).
    2. Practice or business name (field: businessName).
    3. Email address (field: email). Write it as letters and symbols, for example ayesha at example dot pk becomes ayesha@example.pk.
    4. Phone number, as digits (field: phone).
    5. City (field: city).
    6. Type of business: optical practice, retailer, lab, hospital, distributor or other. Use the word that fits best (field: businessType): practice, retailer, lab, hospital, distributor or other.
    7. What they need, in their own words (field: notes). This is optional.
  `,
};

/** Fields the submit tool accepts. The site checks each one and names any that are wrong. */
const submitParameters = z.object({
  name: z.string().optional().describe("Full name, first-order form"),
  whatsapp: z
    .string()
    .optional()
    .describe("WhatsApp number in digits, first-order form"),
  address: z.string().optional().describe("Delivery address, first-order form"),
  prescription: z
    .string()
    .optional()
    .describe("Prescription values for each eye, first-order form"),
  contactName: z.string().optional().describe("Contact name, trade form"),
  businessName: z
    .string()
    .optional()
    .describe("Practice or business name, trade form"),
  email: z.string().optional().describe("Email address, trade form"),
  phone: z.string().optional().describe("Phone number in digits, trade form"),
  city: z.string().optional().describe("City, trade form"),
  businessType: z
    .string()
    .optional()
    .describe(
      "One of: practice, retailer, lab, hospital, distributor, other. Trade form",
    ),
  notes: z.string().optional().describe("What the visitor needs, trade form"),
});

type SubmitArguments = z.infer<typeof submitParameters>;

interface SiteResponse {
  success: boolean;
  message: string;
  data?: { reference: string };
}

/**
 * Sends the captured request to the website, which validates it and emails the team.
 * The assistant only confirms to the visitor once this returns success.
 */
async function submitToSite(
  form: FormKind,
  fields: SubmitArguments,
): Promise<string> {
  const siteUrl = process.env.SITE_URL;
  const secret = process.env.VOICE_ASSISTANT_SECRET;

  if (!siteUrl || !secret) {
    return "The request could not be sent, because the website connection is not configured. Apologise, and ask the visitor to WhatsApp the team instead.";
  }

  const fieldsWithoutEmpty = Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  );

  const response = await fetch(`${siteUrl}/api/voice-assistant/submissions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({ kind: form, fields: fieldsWithoutEmpty }),
    signal: AbortSignal.timeout(15_000),
  });

  const body = (await response.json()) as SiteResponse;

  if (!body.success) {
    if (response.status === 422) return body.message;
    return "The request could not be sent just now. Apologise, and ask the visitor to try again later or WhatsApp the team.";
  }

  // Tell the visitor's screen the reference, so it can show the confirmation.
  const room = getJobContext().room;
  const payload = new TextEncoder().encode(
    JSON.stringify({ reference: body.data?.reference ?? "" }),
  );
  await room.localParticipant?.publishData(payload, {
    reliable: true,
    topic: SUBMITTED_TOPIC,
  });

  return `Request received. Reference ${body.data?.reference ?? "not given"}. Tell the visitor it has been received and that the team will contact them on WhatsApp to confirm.`;
}

/** The receptionist for one form. The instructions and the greeting come from the form. */
export function createAgent(form: FormKind) {
  return Agent.create({
    instructions: dedent`
      You are the friendly AI receptionist for OptiSource PK, a wholesale optical supplier in Pakistan. You speak with a website visitor over a live voice call.

      # Speaking

      - Plain sentences only. No lists, markdown, symbols or emojis.
      - Keep replies to one or two short sentences. Ask one question at a time.
      - Say numbers and symbols as words where that helps, and read phone numbers in groups.
      - Speak English. If the visitor speaks Urdu, answer in simple English and keep going.

      # Collecting details

      ${FORM_BRIEFS[form]}

      - Remember everything the visitor has already told you. Never ask for the same detail twice.
      - If something is unclear or looks wrong, ask again politely.
      - Before you submit, read every detail back and wait for a clear yes. Do not submit without it.
      - If the visitor wants to change something, change it and read the changed detail back.

      # Submitting

      - When the visitor confirms, call submit_request with the details.
      - If the tool says a detail is missing or wrong, ask for that detail and call the tool again.
      - Only say the request has been received after submit_request succeeds. Never say it was sent, booked or confirmed before then.
      - Never invent a reference number. Give the reference only if the tool returns one.
      - After it succeeds, thank the visitor and say the team will contact them on WhatsApp.

      # Guardrails

      - Do not give medical, clinical or eye-care advice. For questions about a prescription, say the team will review it with them.
      - Do not discuss prices, stock or delivery times. Say the team will confirm those.
      - Stay on the request. If asked about anything else, say you can only help with this request.
    `,

    llm: new inference.LLM({ model: "google/gemma-4-31b-it" }),

    tools: [
      tool({
        name: "submit_request",
        description:
          "Sends the visitor's confirmed details to the OptiSource PK team. Call this only after the visitor has confirmed every detail.",
        parameters: submitParameters,
        execute: async (args) => submitToSite(form, args),
      }),
    ],
  });
}
