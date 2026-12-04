export const MAX_LOGO_BYTES = 1024 * 1024;

export type ImageType = "png" | "jpeg";

/**
 * Decides the type from the file's first bytes. The file name and the browser's declared
 * type are both chosen by whoever sent the file, so neither is trusted.
 */
export function imageTypeFromHeader(head: Uint8Array): ImageType | null {
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return "png";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  return null;
}
