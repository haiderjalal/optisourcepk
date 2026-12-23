/**
 * Turns a spoken RX order into the shop RX form's values. The words are read by
 * the shared order parser (shop profile); this file maps the results onto the
 * shop form's fields and matches the spoken shop name to a customer.
 *
 * Pure, so it can be unit-tested. Nothing is saved here.
 */
import {
  parseOrderSpeech,
  type VoiceFillEntry,
} from "@/retail/features/orders/voice/parseOrderSpeech";

export type LensType = "sv" | "kry" | "dbf" | "prog";

export interface RxEyeFill {
  sph?: string;
  cyl?: string;
  ax?: string;
  add?: string;
  dia?: string;
  base?: string;
  fittingHeight?: string;
  prism?: string;
  ipd?: string;
}

export interface RxVoiceFill {
  patient?: string;
  optician?: string;
  customerId?: string;
  eyes: { R?: RxEyeFill; L?: RxEyeFill };
  lensDescription?: string;
  lensType?: LensType;
  coating?: string;
  rate?: string;
  cost?: string;
  quantity?: string;
  discount?: string;
  notes?: string;
}

export interface VoiceCustomer {
  id: string;
  shop_name: string;
  customer_name: string;
}

export interface RxVoiceResult {
  fill: RxVoiceFill;
  /** What was filled, for the list shown under the panel. */
  filled: { label: string; value: string }[];
  /** Things heard but not filled, and things this form does not have. */
  notes: string[];
}

/** Shop-side words for the three lens types the form offers. Checked in order. */
const LENS_TYPE_WORDS: [RegExp, LensType][] = [
  [/\b(kry|kryptok|krypton)\b/i, "kry"],
  [/\b(dbf|bifocal)\b/i, "dbf"],
  [/\b(prog|progressive)\b/i, "prog"],
  [/\b(sv|single vision|single)\b/i, "sv"],
];

/** The lens type named in a phrase, if any. */
export function lensTypeFrom(text: string): LensType | undefined {
  for (const [pattern, type] of LENS_TYPE_WORDS) {
    if (pattern.test(text)) return type;
  }
  return undefined;
}

/**
 * The customer whose shop or name shares the most spoken words. Words shorter
 * than three letters are ignored, and a tie means no match, so a wrong
 * customer is never picked.
 */
export function matchCustomer(
  spoken: string,
  customers: VoiceCustomer[],
): VoiceCustomer | undefined {
  const words = spoken
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return undefined;

  let best: VoiceCustomer | undefined;
  let bestScore = 0;
  let tied = false;
  for (const customer of customers) {
    const hay = `${customer.shop_name} ${customer.customer_name}`.toLowerCase();
    const score = words.filter((w) => hay.includes(w)).length;
    if (score > bestScore) {
      best = customer;
      bestScore = score;
      tied = false;
    } else if (score > 0 && score === bestScore) {
      tied = true;
    }
  }
  return bestScore > 0 && !tied ? best : undefined;
}

/** The form stores plain numbers: a leading "+" is dropped, so "+2.50" becomes "2.50". */
function plain(value: string): string {
  return value.replace(/^\+/, "");
}

const EYE_FIELD: Record<string, keyof RxEyeFill> = {
  sph: "sph",
  cyl: "cyl",
  axis: "ax",
  add: "add",
  pd: "ipd",
  hd: "fittingHeight",
  prism: "prism",
  dia: "dia",
  base: "base",
};

/** Paths the shop form does not have. Each one gets a note rather than a silent drop. */
const NOT_ON_RX_FORM: Record<string, string> = {
  delivery_date: "Delivery date",
  advance: "Advance",
  address: "Address",
  prescribed_by: "Prescribed by",
  checked_by: "Checked by",
  phone: "Phone",
  lens_source: "Lens source",
  "items.0.description": "Frame",
};

export function rxVoiceFill(
  transcript: string,
  today: string,
  customers: VoiceCustomer[],
): RxVoiceResult {
  const parsed = parseOrderSpeech(transcript, today, "shop");
  const fill: RxVoiceFill = { eyes: {} };
  const filled: { label: string; value: string }[] = [];
  const notes = [...parsed.notes];

  const setEye = (eye: "R" | "L", key: keyof RxEyeFill, value: string) => {
    fill.eyes[eye] = { ...fill.eyes[eye], [key]: value };
  };

  for (const entry of parsed.entries as VoiceFillEntry[]) {
    const value = plain(entry.value);
    const eyeMatch = /^rx\.(r|l)\.(\w+)$/.exec(entry.path);
    if (eyeMatch) {
      const key = EYE_FIELD[eyeMatch[2]];
      if (key) setEye(eyeMatch[1] === "r" ? "R" : "L", key, value);
      filled.push({ label: entry.label, value });
      continue;
    }

    switch (entry.path) {
      case "name":
        fill.patient = value;
        break;
      case "optician":
        fill.optician = value;
        break;
      case "bill": {
        const customer = matchCustomer(entry.value, customers);
        if (customer) {
          fill.customerId = customer.id;
          filled.push({ label: "Bill to", value: customer.shop_name });
        } else {
          notes.push(
            `No customer matched "${entry.value}". Choose Bill To by hand.`,
          );
        }
        continue;
      }
      case "items.1.description":
        fill.lensDescription = entry.value;
        break;
      case "items.0.price":
      case "items.1.price":
        // The lens price is the sale price; a frame price is used only if no lens price is said.
        if (entry.path === "items.1.price" || !fill.rate) fill.rate = value;
        break;
      case "quantity":
        fill.quantity = value;
        break;
      case "discount":
        fill.discount = value;
        break;
      case "cost":
        fill.cost = value;
        break;
      case "coating":
        fill.coating = entry.value;
        break;
      case "lenstype": {
        const type = lensTypeFrom(entry.value);
        if (type) fill.lensType = type;
        else
          notes.push(
            `Lens type "${entry.value}" was not recognised. Pick SV, KRY, DBF or PROG.`,
          );
        break;
      }
      case "notes":
        fill.notes = entry.value;
        break;
      default:
        if (NOT_ON_RX_FORM[entry.path]) {
          notes.push(
            `${NOT_ON_RX_FORM[entry.path]} is not on RX orders, so it was not filled in.`,
          );
        }
        continue;
    }
    filled.push({ label: entry.label, value: entry.value });
  }

  // A lens type can be said in words, such as "progressive", inside the lens description.
  if (!fill.lensType && fill.lensDescription) {
    const type = lensTypeFrom(fill.lensDescription);
    if (type) fill.lensType = type;
  }
  if (fill.lensType)
    filled.push({ label: "Lens type", value: fill.lensType.toUpperCase() });

  return { fill, filled, notes };
}
