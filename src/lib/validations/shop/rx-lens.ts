import { z } from "zod";

/** Collapses runs of spaces and trims the ends, so "Essilor  1.67 " and "Essilor 1.67" match. */
export function cleanLensName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export const rxLensNameSchema = z.object({
  id: z.string().min(1, "That description was not found."),
  name: z
    .string()
    .transform(cleanLensName)
    .pipe(
      z
        .string()
        .min(2, "Enter the description, for example Essilor 1.67 Blue Cut.")
        .max(120, "Keep the description under 120 characters."),
    ),
});
