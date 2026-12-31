/**
 * The New Year offer popup on the public site. Shown until the year turns over
 * in Karachi, and at most once per browser tab session so it does not reappear
 * on every page. Kept pure so the window and the once-per-session rule are
 * testable without a browser.
 */

/** The offer runs until the first instant of 2027 in Karachi time. */
export const NEW_YEAR_OFFER_ENDS_AT = "2027-01-01T00:00:00+05:00";

/** The sessionStorage key that records the popup has been shown this session. */
export const NEW_YEAR_OFFER_STORAGE_KEY = "optisource:new-year-offer-2027";

/** True while the offer is running. */
export function isNewYearOfferActive(now: Date = new Date()): boolean {
  return now.getTime() < new Date(NEW_YEAR_OFFER_ENDS_AT).getTime();
}

type OfferStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * True if the popup was already shown in this session. Storage can be blocked
 * (private mode, strict settings); in that case the popup is treated as unseen
 * and may show again, which is harmless.
 */
export function hasSeenNewYearOffer(storage: OfferStorage): boolean {
  try {
    return storage.getItem(NEW_YEAR_OFFER_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Records that the popup has been shown in this session. */
export function markNewYearOfferSeen(storage: OfferStorage): void {
  try {
    storage.setItem(NEW_YEAR_OFFER_STORAGE_KEY, "1");
  } catch {
    // Blocked storage: the popup may show again on the next page. Acceptable.
  }
}
