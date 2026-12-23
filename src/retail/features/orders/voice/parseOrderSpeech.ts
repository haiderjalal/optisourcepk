/**
 * Turns a spoken (or typed) order into order form values.
 *
 * Understands English, Urdu script and Roman Urdu, e.g.
 *   "power minus 2.75 and minus 1.75, excess 250, addition plus 1,
 *    prescribed by Dr Ahmed, checked by Ali, delivery 3 days, lens stock"
 *   "پاور منفی دو اعشاریہ سات پانچ اور منفی ایک اعشاریہ سات پانچ"
 *
 * Pure and framework-free, so it can be unit-tested. Output keys are the
 * order form's field paths, and every value is a string, as the form stores it.
 * Nothing here saves anything: the user checks the filled form before saving.
 */

export interface VoiceFillEntry {
  /** Form field path, e.g. `rx.r.sph`, `name`, `items.0.price`. */
  path: string;
  /** Short label for showing what was filled, e.g. "Right SPH". */
  label: string;
  value: string;
}

export interface VoiceFillResult {
  entries: VoiceFillEntry[];
  /** Things heard but not filled (out of range, unclear date), for the user to fix. */
  notes: string[];
}

type Eye = "r" | "l";

// ─── Vocabulary ──────────────────────────────────────────────────────────────

const NUM_WORDS = new Map<string, number>([
  ["zero", 0],
  ["sifr", 0],
  ["صفر", 0],
  ["one", 1],
  ["ek", 1],
  ["aik", 1],
  ["ایک", 1],
  ["two", 2],
  ["do", 2],
  ["دو", 2],
  ["three", 3],
  ["teen", 3],
  ["تین", 3],
  ["four", 4],
  ["char", 4],
  ["چار", 4],
  ["five", 5],
  ["paanch", 5],
  ["panch", 5],
  ["پانچ", 5],
  ["six", 6],
  ["chhe", 6],
  ["chay", 6],
  ["چھ", 6],
  ["seven", 7],
  ["saat", 7],
  ["سات", 7],
  ["eight", 8],
  ["aath", 8],
  ["آٹھ", 8],
  ["nine", 9],
  ["nau", 9],
  ["نو", 9],
  ["ten", 10],
  ["das", 10],
  ["دس", 10],
  ["eleven", 11],
  ["gyarah", 11],
  ["گیارہ", 11],
  ["twelve", 12],
  ["barah", 12],
  ["بارہ", 12],
  ["thirteen", 13],
  ["terah", 13],
  ["تیرہ", 13],
  ["fourteen", 14],
  ["chaudah", 14],
  ["چودہ", 14],
  ["fifteen", 15],
  ["pandrah", 15],
  ["پندرہ", 15],
  ["sixteen", 16],
  ["solah", 16],
  ["سولہ", 16],
  ["seventeen", 17],
  ["satrah", 17],
  ["سترہ", 17],
  ["eighteen", 18],
  ["atharah", 18],
  ["اٹھارہ", 18],
  ["nineteen", 19],
  ["unnees", 19],
  ["انیس", 19],
  ["twenty", 20],
  ["bees", 20],
  ["بیس", 20],
  ["ikkees", 21],
  ["ikkis", 21],
  ["اکیس", 21],
  ["bais", 22],
  ["بائیس", 22],
  ["teis", 23],
  ["تیئیس", 23],
  ["chaubis", 24],
  ["چوبیس", 24],
  ["pachees", 25],
  ["pachchees", 25],
  ["پچیس", 25],
  ["chhabbis", 26],
  ["چھبیس", 26],
  ["sattais", 27],
  ["ستائیس", 27],
  ["atthais", 28],
  ["اٹھائیس", 28],
  ["untees", 29],
  ["انتیس", 29],
  ["thirty", 30],
  ["tees", 30],
  ["تیس", 30],
  ["forty", 40],
  ["chalees", 40],
  ["chaalis", 40],
  ["چالیس", 40],
  ["fifty", 50],
  ["pachas", 50],
  ["pachaas", 50],
  ["پچاس", 50],
  ["sixty", 60],
  ["saath", 60],
  ["ساٹھ", 60],
  ["seventy", 70],
  ["sattar", 70],
  ["ستر", 70],
  ["eighty", 80],
  ["assi", 80],
  ["اسی", 80],
  ["ninety", 90],
  ["nabbe", 90],
  ["نوے", 90],
]);

/** Multipliers: "two hundred fifty", "one thousand". */
const MULTIPLIERS = new Map<string, "h" | "k">([
  ["hundred", "h"],
  ["sau", "h"],
  ["سو", "h"],
  ["thousand", "k"],
  ["hazar", "k"],
  ["ہزار", "k"],
]);

/** Fractions spoken as one word: "sawa two" is not used; "sawa" alone is 1.25. */
const FRACTIONS = new Map<string, number>([
  ["aadha", 0.5],
  ["aadhaa", 0.5],
  ["آدھا", 0.5],
  ["sawa", 1.25],
  ["سوا", 1.25],
  ["dedh", 1.5],
  ["ڈیڑھ", 1.5],
  ["dhai", 2.5],
  ["ڈھائی", 2.5],
]);

const POINT_WORDS = new Set([
  "point",
  "dot",
  "ponint",
  "پوائنٹ",
  "نقطہ",
  "نقطه",
  "اعشاریہ",
  "اعشاریه",
]);

const MINUS_WORDS = new Set(["minus", "negative", "manfi", "منفی", "-"]);
const PLUS_WORDS = new Set(["plus", "positive", "musbat", "مثبت", "+"]);

const DIGIT_LITERAL = /^[+-]?\d+(\.\d+)?$/;

type Scan =
  | "sph"
  | "cyl"
  | "axis"
  | "add"
  | "pd"
  | "hd"
  | "advance"
  | "discount"
  | "phone"
  | "name"
  | "address"
  | "prescribed"
  | "checked"
  | "delivery"
  | "prism"
  | "frame"
  | "lens"
  | "price"
  | "lab"
  | "stock"
  | "dia"
  | "base"
  | "quantity"
  | "cost"
  | "optician"
  | "bill"
  | "coating"
  | "lenstype"
  | "notes";

/** Extra words the shop RX form understands. Only used with the "shop" profile. */
const SHOP_LABELS = new Map<string, Scan>([
  ["patient", "name"],
  ["optician", "optician"],
  ["bill", "bill"],
  ["shop", "bill"],
  ["coating", "coating"],
  ["type", "lenstype"],
  ["dia", "dia"],
  ["diameter", "dia"],
  ["base", "base"],
  ["ipd", "pd"],
  ["quantity", "quantity"],
  ["qty", "quantity"],
  ["cost", "cost"],
  ["purchase", "cost"],
  ["notes", "notes"],
  ["remarks", "notes"],
]);

const LABELS = new Map<string, Scan>([
  ["power", "sph"],
  ["sph", "sph"],
  ["sphere", "sph"],
  ["spherical", "sph"],
  ["پاور", "sph"],
  ["پاوار", "sph"],
  ["cyl", "cyl"],
  ["cylinder", "cyl"],
  ["excess", "cyl"],
  ["سلنڈر", "cyl"],
  ["سلینڈر", "cyl"],
  ["axis", "axis"],
  ["axes", "axis"],
  ["محور", "axis"],
  ["add", "add"],
  ["addition", "add"],
  ["ایڈ", "add"],
  ["ایڈیشن", "add"],
  ["اضافہ", "add"],
  ["pd", "pd"],
  ["pupillary", "pd"],
  ["hd", "hd"],
  ["height", "hd"],
  ["prism", "prism"],
  ["پرزم", "prism"],
  ["advance", "advance"],
  ["deposit", "advance"],
  ["ایڈوانس", "advance"],
  ["discount", "discount"],
  ["ڈسکاؤنٹ", "discount"],
  ["رعایت", "discount"],
  ["phone", "phone"],
  ["mobile", "phone"],
  ["contact", "phone"],
  ["فون", "phone"],
  ["موبائل", "phone"],
  ["name", "name"],
  ["naam", "name"],
  ["نام", "name"],
  ["address", "address"],
  ["pata", "address"],
  ["پتہ", "address"],
  ["پتا", "address"],
  ["prescribed", "prescribed"],
  ["doctor", "prescribed"],
  ["ڈاکٹر", "prescribed"],
  ["checked", "checked"],
  ["چیک", "checked"],
  ["delivery", "delivery"],
  ["deliver", "delivery"],
  ["ڈیلیوری", "delivery"],
  ["ڈلیوری", "delivery"],
  ["frame", "frame"],
  ["frames", "frame"],
  ["item", "frame"],
  ["فریم", "frame"],
  ["lens", "lens"],
  ["lenses", "lens"],
  ["لینز", "lens"],
  ["لینس", "lens"],
  ["price", "price"],
  ["rate", "price"],
  ["قیمت", "price"],
  ["lab", "lab"],
  ["stock", "stock"],
]);

const EYE_WORDS = new Map<string, Eye | "both">([
  ["right", "r"],
  ["dayan", "r"],
  ["dayen", "r"],
  ["daayan", "r"],
  ["دائیں", "r"],
  ["دایاں", "r"],
  ["left", "l"],
  ["bayan", "l"],
  ["bayen", "l"],
  ["baayan", "l"],
  ["بائیں", "l"],
  ["بایاں", "l"],
  ["both", "both"],
  ["dono", "both"],
  ["دونوں", "both"],
]);

/** Words that carry no meaning for the form and are skipped. */
const FILLERS = new Set([
  "is",
  "are",
  "was",
  "the",
  "a",
  "an",
  "of",
  "and",
  "by",
  "with",
  "to",
  "for",
  "it",
  "this",
  "that",
  "please",
  "eye",
  "date",
  "ok",
  "okay",
  "rupees",
  "rs",
  "ye",
  "yeh",
  "yah",
  "hai",
  "hain",
  "ka",
  "ki",
  "ke",
  "ko",
  "mein",
  "main",
  "me",
  "se",
  "aur",
  "اور",
  "ہے",
  "ہیں",
  "کا",
  "کی",
  "کے",
  "کو",
  "میں",
  "یہ",
  "ہو",
  "روپے",
]);

const MONTHS = new Map<string, number>([
  ["jan", 1],
  ["january", 1],
  ["feb", 2],
  ["february", 2],
  ["mar", 3],
  ["march", 3],
  ["apr", 4],
  ["april", 4],
  ["may", 5],
  ["jun", 6],
  ["june", 6],
  ["jul", 7],
  ["july", 7],
  ["aug", 8],
  ["august", 8],
  ["sep", 9],
  ["sept", 9],
  ["september", 9],
  ["oct", 10],
  ["october", 10],
  ["nov", 11],
  ["november", 11],
  ["dec", 12],
  ["december", 12],
]);

const TODAY_WORDS = new Set(["today", "aaj", "آج"]);
const TOMORROW_WORDS = new Set(["tomorrow", "kal", "کل"]);
const DAY_UNITS = new Set(["day", "days", "din", "dino", "دن", "دنوں"]);
const WEEK_UNITS = new Set(["week", "weeks", "hafta", "hafte", "ہفتہ", "ہفتے"]);

// Allowed ranges. Values outside them are reported, not filled.
const RANGE: Record<
  "sph" | "cyl" | "add" | "pd" | "hd" | "axis",
  [number, number]
> = {
  sph: [-30, 30],
  cyl: [-12, 12],
  add: [0, 4],
  pd: [20, 80],
  hd: [0, 60],
  axis: [0, 180],
};

const FIELD_LABEL: Record<
  "sph" | "cyl" | "axis" | "add" | "pd" | "hd",
  string
> = {
  sph: "SPH",
  cyl: "CYL",
  axis: "AXIS",
  add: "ADD",
  pd: "PD",
  hd: "HD",
};

const EYE_NAME: Record<Eye, string> = { r: "Right", l: "Left" };

// ─── Step 1: text into word and number tokens ────────────────────────────────

/** Urdu and Arabic-Indic digits (۰-۹ and ٠-٩) to plain 0-9. */
function toAsciiDigits(text: string): string {
  return text.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (c) => {
    const code = c.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

export function tokenize(raw: string): string[] {
  return (
    toAsciiDigits(raw)
      .replace(/[−–—]/g, "-")
      .toLowerCase()
      // "twenty-one" is two words; a "-" before a digit stays a minus sign.
      .replace(/(?<=\p{L})-(?=\p{L})/gu, " ")
      .replace(/[,،;:!?؟۔"'()]/g, " ")
      .split(/\s+/)
      .map((t) => t.replace(/^\.+|\.+$/g, ""))
      .filter(Boolean)
  );
}

// ─── Step 2: words into numbers ──────────────────────────────────────────────

type RunItem = { k: "u" | "t" | "h" | "k"; v: number };

function isNumberWord(t: string): boolean {
  return NUM_WORDS.has(t) || MULTIPLIERS.has(t);
}

function wordItem(t: string): RunItem {
  const mult = MULTIPLIERS.get(t);
  if (mult === "h") return { k: "h", v: 100 };
  if (mult === "k") return { k: "k", v: 1000 };
  const v = NUM_WORDS.get(t) ?? 0;
  return { k: v < 10 ? "u" : "t", v };
}

/**
 * "two hundred fifty" → 250; "seven five" → 75 (digits one after another, as
 * in a phone number); "twenty five" → 25.
 */
function composeRun(run: RunItem[]): string {
  if (run.some((r) => r.k === "h" || r.k === "k")) {
    let total = 0;
    let current = 0;
    for (const r of run) {
      if (r.k === "h") current = (current || 1) * 100;
      else if (r.k === "k") {
        total += (current || 1) * 1000;
        current = 0;
      } else current += r.v;
    }
    return String(total + current);
  }
  if (run.length === 1) return String(run[0].v);
  if (run.every((r) => r.k === "u"))
    return run.map((r) => String(r.v)).join("");
  return String(run.reduce((sum, r) => sum + r.v, 0));
}

type Tok = { k: "num"; s: string } | { k: "word"; s: string };

/** Joins number words into numbers, applies signs and decimals, leaves other words. */
function composeTokens(tokens: string[]): Tok[] {
  const out: Tok[] = [];
  let sign = "";
  let i = 0;

  const pushNumber = (value: string) => {
    const signed = /^[+-]/.test(value) || !sign ? value : sign + value;
    out.push({ k: "num", s: signed });
    sign = "";
  };

  while (i < tokens.length) {
    const t = tokens[i];

    if (MINUS_WORDS.has(t)) {
      sign = "-";
      i++;
      continue;
    }
    if (PLUS_WORDS.has(t)) {
      sign = "+";
      i++;
      continue;
    }

    if (FRACTIONS.has(t)) {
      pushNumber(String(FRACTIONS.get(t)));
      i++;
      continue;
    }

    let value: string | null = null;
    if (DIGIT_LITERAL.test(t)) {
      value = t;
      i++;
    } else if (isNumberWord(t)) {
      const run: RunItem[] = [];
      while (i < tokens.length && isNumberWord(tokens[i])) {
        run.push(wordItem(tokens[i]));
        i++;
      }
      value = composeRun(run);
    }

    if (value !== null) {
      // "two point seven five" → 2.75
      const next = tokens[i];
      const after = tokens[i + 1];
      if (
        POINT_WORDS.has(next) &&
        after !== undefined &&
        (DIGIT_LITERAL.test(after) || isNumberWord(after))
      ) {
        i++;
        let decimals: string;
        if (DIGIT_LITERAL.test(tokens[i])) {
          decimals = tokens[i];
          i++;
        } else {
          const run: RunItem[] = [];
          while (i < tokens.length && isNumberWord(tokens[i])) {
            run.push(wordItem(tokens[i]));
            i++;
          }
          decimals = composeRun(run);
        }
        value = `${value}.${decimals}`;
      }
      pushNumber(value);
      continue;
    }

    sign = "";
    out.push({ k: "word", s: t });
    i++;
  }

  return out;
}

// ─── Step 3: read the labelled fields ────────────────────────────────────────

interface NumEntry {
  s: string;
  eye: Eye | null;
}

const NUMERIC_SCANS = [
  "sph",
  "cyl",
  "axis",
  "add",
  "pd",
  "hd",
  "advance",
  "discount",
  // Shop RX orders only; the retail form never reads these.
  "dia",
  "base",
  "quantity",
  "cost",
] as const;
type NumericScan = (typeof NUMERIC_SCANS)[number];
type TextScan =
  | "phone"
  | "name"
  | "address"
  | "prescribed"
  | "checked"
  | "delivery"
  | "prism"
  | "frame"
  | "lens"
  // Shop RX orders only.
  | "optician"
  | "bill"
  | "coating"
  | "lenstype"
  | "notes";

function isNumericScan(s: Scan): s is NumericScan {
  return (NUMERIC_SCANS as readonly string[]).includes(s);
}

function isTextScan(s: Scan): s is TextScan {
  return [
    "phone",
    "name",
    "address",
    "prescribed",
    "checked",
    "delivery",
    "prism",
    "frame",
    "lens",
    "optician",
    "bill",
    "coating",
    "lenstype",
    "notes",
  ].includes(s);
}

interface Scanned {
  numbers: Record<NumericScan, NumEntry[]>;
  texts: Record<TextScan, string[]>;
  /** Prices for item 0 (frame) and item 1 (lens). */
  prices: [string[], string[]];
  lensSource: "lab" | "stock" | null;
}

function scan(toks: Tok[], labels: Map<string, Scan>): Scanned {
  const numbers: Record<NumericScan, NumEntry[]> = {
    sph: [],
    cyl: [],
    axis: [],
    add: [],
    pd: [],
    hd: [],
    advance: [],
    discount: [],
    dia: [],
    base: [],
    quantity: [],
    cost: [],
  };
  const texts: Record<TextScan, string[]> = {
    phone: [],
    name: [],
    address: [],
    prescribed: [],
    checked: [],
    delivery: [],
    prism: [],
    frame: [],
    lens: [],
    optician: [],
    bill: [],
    coating: [],
    lenstype: [],
    notes: [],
  };
  const prices: [string[], string[]] = [[], []];
  let lensSource: "lab" | "stock" | null = null;

  let cur: Scan | null = null;
  let eye: Eye | null = null;
  // The eye a shared measurement (IPD, height, dia, base) belongs to. It is set only
  // when the eye word comes directly before that measurement's label.
  let labelEye: Eye | null = null;
  let eyeFresh = false;
  let item: 0 | 1 = 0;

  for (const tok of toks) {
    if (tok.k === "num") {
      if (!cur) continue;
      if (isNumericScan(cur)) {
        const shared =
          cur === "pd" || cur === "hd" || cur === "dia" || cur === "base";
        numbers[cur].push({ s: tok.s, eye: shared ? labelEye : eye });
      } else if (cur === "frame" || cur === "lens") {
        // A lens index always has a decimal point (1.67); a price is a whole number.
        if (tok.s.includes(".")) texts[cur].push(tok.s);
        else prices[cur === "lens" ? 1 : 0].push(tok.s);
      } else if (cur === "price") {
        prices[item].push(tok.s);
      } else if (isTextScan(cur)) {
        texts[cur].push(tok.s);
      }
      continue;
    }

    const w = tok.s;
    const eyeWord = EYE_WORDS.get(w);
    if (eyeWord !== undefined) {
      eye = eyeWord === "both" ? null : eyeWord;
      eyeFresh = eyeWord !== "both";
      continue;
    }

    const label = labels.get(w);
    if (label) {
      labelEye = eyeFresh ? eye : null;
      eyeFresh = false;
      if (label === "lab" || label === "stock") {
        lensSource = label;
        cur = null;
        continue;
      }
      if (label === "frame") item = 0;
      if (label === "lens") item = 1;
      cur = label;
      continue;
    }

    if (FILLERS.has(w) || !cur) continue;
    if (isTextScan(cur)) texts[cur].push(w);
  }

  return { numbers, texts, prices, lensSource };
}

// ─── Step 4: decide which eye each value belongs to ──────────────────────────

/**
 * A value named for an eye goes to that eye. A single unnamed value applies to
 * every eye not already named (so "excess 250" sets both eyes). Two or more
 * unnamed values go to the right eye, then the left.
 */
function assignEyes(list: NumEntry[]): { eye: Eye; s: string }[] {
  const out: { eye: Eye; s: string }[] = [];
  const named = new Set<Eye>();
  const unnamed: string[] = [];
  for (const n of list) {
    if (n.eye) {
      out.push({ eye: n.eye, s: n.s });
      named.add(n.eye);
    } else unnamed.push(n.s);
  }
  const free: Eye[] = (["r", "l"] as Eye[]).filter((e) => !named.has(e));
  if (unnamed.length === 1) {
    for (const e of free) out.push({ eye: e, s: unnamed[0] });
  } else {
    unnamed.forEach((s, i) => {
      const e = free[i];
      if (e) out.push({ eye: e, s });
    });
  }
  return out;
}

// ─── Step 5: values and formatting ───────────────────────────────────────────

function titleCase(words: string[]): string {
  return words
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /(^|\s)([a-z])/g,
      (_, space: string, letter: string) => space + letter.toUpperCase(),
    );
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Delivery phrase → ISO date, or null if it is not understood. */
export function parseDeliveryPhrase(
  words: string[],
  today: string,
): string | null {
  const w = words.map((x) => x.toLowerCase());

  const monthWord = w.find((x) => MONTHS.has(x));
  if (monthWord) {
    const dayWord = w.find((x) => /^\d{1,2}$/.test(x));
    if (!dayWord) return null;
    const yearWord = w.find((x) => /^\d{4}$/.test(x));
    const month = MONTHS.get(monthWord) ?? 1;
    const build = (year: number) =>
      `${year}-${String(month).padStart(2, "0")}-${String(Number(dayWord)).padStart(2, "0")}`;
    const year = yearWord ? Number(yearWord) : Number(today.slice(0, 4));
    const iso = build(year);
    // No year said and the date has passed: it means next year.
    return !yearWord && iso < today ? build(year + 1) : iso;
  }

  const unitAt = w.findIndex((x) => DAY_UNITS.has(x) || WEEK_UNITS.has(x));
  if (unitAt >= 0) {
    const before = w[unitAt - 1] ?? "";
    const n = /^\d+$/.test(before) ? Number(before) : 1;
    const days = WEEK_UNITS.has(w[unitAt]) ? n * 7 : n;
    return addDaysIso(today, days);
  }

  if (w.some((x) => TODAY_WORDS.has(x))) return today;
  if (w.some((x) => TOMORROW_WORDS.has(x))) return addDaysIso(today, 1);
  return null;
}

function powerValue(raw: string, field: "sph" | "cyl" | "add"): string | null {
  let n = Number(raw);
  if (!Number.isFinite(n)) return null;
  // Optical shorthand: "250" means 2.50.
  if (Number.isInteger(n) && Math.abs(n) >= 100 && Math.abs(n) <= 999) n /= 100;
  const [min, max] = RANGE[field];
  if (n < min || n > max) return null;
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
}

function plainValue(raw: string, field: "axis" | "pd" | "hd"): string | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const [min, max] = RANGE[field];
  if (n < min || n > max) return null;
  if (field === "axis" && !Number.isInteger(n)) return null;
  return String(n);
}

// ─── Public entry point ──────────────────────────────────────────────────────

/**
 * Parses a transcript into form values. `today` is the shop's date (ISO), used
 * for relative delivery dates such as "tomorrow" or "3 days".
 */
/** "retail" is the retail order form. "shop" is the RX order form in the shop, which has extra fields. */
export type VoiceProfile = "retail" | "shop";

export function parseOrderSpeech(
  transcript: string,
  today: string,
  profile: VoiceProfile = "retail",
): VoiceFillResult {
  const labels =
    profile === "shop" ? new Map([...LABELS, ...SHOP_LABELS]) : LABELS;
  const { numbers, texts, prices, lensSource } = scan(
    composeTokens(tokenize(transcript)),
    labels,
  );
  const entries: VoiceFillEntry[] = [];
  const notes: string[] = [];

  const add = (path: string, label: string, value: string) =>
    entries.push({ path, label, value });

  // Rx: power, cylinder, addition, axis, PD, height.
  for (const field of ["sph", "cyl", "add", "axis", "pd", "hd"] as const) {
    for (const { eye, s } of assignEyes(numbers[field])) {
      const value =
        field === "sph" || field === "cyl" || field === "add"
          ? powerValue(s, field)
          : plainValue(s, field);
      const label = `${EYE_NAME[eye]} ${FIELD_LABEL[field]}`;
      if (value === null) {
        notes.push(`${label} "${s}" is out of range, so it was not filled in.`);
      } else add(`rx.${eye}.${field}`, label, value);
    }
  }

  // Prism applies to both eyes unless the speech names one.
  if (texts.prism.length) {
    const value = titleCase(texts.prism);
    add("rx.r.prism", "Right Prism", value);
    add("rx.l.prism", "Left Prism", value);
  }

  // People.
  const phoneDigits = texts.phone.join("").replace(/\D/g, "");
  if (phoneDigits.length >= 7) add("phone", "Phone", phoneDigits);
  else if (texts.phone.length)
    notes.push(`Phone "${texts.phone.join(" ")}" is too short.`);

  if (texts.name.length) add("name", "Name", titleCase(texts.name));
  if (texts.address.length) add("address", "Address", titleCase(texts.address));
  if (texts.prescribed.length)
    add("prescribed_by", "Prescribed by", titleCase(texts.prescribed));
  if (texts.checked.length)
    add("checked_by", "Checked by", titleCase(texts.checked));

  // Delivery date.
  if (texts.delivery.length) {
    const iso = parseDeliveryPhrase(texts.delivery, today);
    if (iso) add("delivery_date", "Delivery date", iso);
    else
      notes.push(
        `Delivery "${texts.delivery.join(" ")}" was not understood. Set the date by hand.`,
      );
  }

  // Lens and frame.
  if (lensSource)
    add("lens_source", "Lenses", lensSource === "lab" ? "lab" : "stock");
  if (texts.frame.length)
    add("items.0.description", "Frame", titleCase(texts.frame));
  if (texts.lens.length)
    add("items.1.description", "Lens", titleCase(texts.lens));
  if (prices[0][0]) add("items.0.price", "Frame price", prices[0][0]);
  if (prices[1][0]) add("items.1.price", "Lens price", prices[1][0]);

  // Shop RX fields. These are empty unless the shop profile read them.
  for (const field of ["dia", "base"] as const) {
    for (const { eye, s: raw } of assignEyes(numbers[field])) {
      add(`rx.${eye}.${field}`, `${EYE_NAME[eye]} ${field.toUpperCase()}`, raw);
    }
  }
  if (numbers.quantity[0])
    add(
      "quantity",
      "Quantity",
      String(Math.abs(Math.round(Number(numbers.quantity[0].s)))),
    );
  if (numbers.cost[0])
    add("cost", "Purchase price", String(Math.abs(Number(numbers.cost[0].s))));
  if (texts.optician.length)
    add("optician", "Optician", titleCase(texts.optician));
  if (texts.bill.length) add("bill", "Bill to", titleCase(texts.bill));
  if (texts.coating.length) add("coating", "Coating", titleCase(texts.coating));
  if (texts.lenstype.length)
    add("lenstype", "Lens type", texts.lenstype.join(" "));
  if (texts.notes.length) {
    const text = texts.notes.join(" ");
    add("notes", "Notes", text.charAt(0).toUpperCase() + text.slice(1));
  }

  // Money.
  if (numbers.advance[0])
    add("advance", "Advance", String(Math.abs(Number(numbers.advance[0].s))));
  if (numbers.discount[0])
    add(
      "discount",
      "Discount",
      String(Math.abs(Number(numbers.discount[0].s))),
    );

  if (entries.length === 0 && notes.length === 0) {
    notes.push(
      "Nothing was recognised. Try again, or type the order in the box.",
    );
  }

  return { entries, notes };
}