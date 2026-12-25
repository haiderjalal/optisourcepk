// AES-GCM helpers for the offline copy. The key is non-extractable, so script
// can use it to encrypt and decrypt but never read its raw bytes back.

const ALGORITHM = "AES-GCM";
const KEY_BITS = 256;
const IV_BYTES = 12;

export interface SealedPayload {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

export function generateVaultKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: ALGORITHM, length: KEY_BITS },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealText(
  key: CryptoKey,
  plaintext: string,
): Promise<SealedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(IV_BYTES)));
  const data = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return { iv, data };
}

/** Throws if the key is wrong or the stored bytes were altered (GCM authenticates them). */
export async function openText(
  key: CryptoKey,
  payload: SealedPayload,
): Promise<string> {
  const plain = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: payload.iv },
    key,
    payload.data,
  );
  return new TextDecoder().decode(plain);
}
