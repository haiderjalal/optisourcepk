import { z } from "zod";

import { PHONE_PATTERN } from "./phone";

/**
 * The one definition of a valid first-order request from the QR card.
 *
 * Imported by the form and by the route handler, so the rules on the page and
 * on the server can never drift apart.
 */
export const firstOrderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name.")
    .max(80, "That name is too long."),

  address: z
    .string()
    .trim()
    .min(5, "Please enter your address.")
    .max(300, "That address is too long."),

  whatsapp: z
    .string()
    .trim()
    .min(1, "Please enter your WhatsApp number.")
    .max(24)
    .regex(PHONE_PATTERN, "Please enter a valid Pakistani phone number."),

  prescription: z
    .string()
    .trim()
    .min(3, "Please enter your prescription.")
    .max(2000, "Please keep the prescription under 2000 characters."),

  // Honeypot: a real visitor never fills this in. Bots that do are answered
  // as if the request had worked, so they learn nothing.
  company: z.string().optional(),
});

export type FirstOrderPayload = z.infer<typeof firstOrderSchema>;
