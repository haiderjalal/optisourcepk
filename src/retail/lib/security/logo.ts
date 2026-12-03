const BRANDING_PATH = "/storage/v1/object/public/branding/";

/**
 * The invoice route fetches the logo on the server. Only a logo this app uploaded to the
 * branding bucket of this project may be fetched: any other URL could point the server at
 * an internal address.
 */
export function isBrandingLogoUrl(logoUrl: string, supabaseUrl: string): boolean {
  let logo: URL;
  let project: URL;
  try {
    logo = new URL(logoUrl);
    project = new URL(supabaseUrl);
  } catch {
    return false;
  }
  return (
    logo.protocol === "https:" &&
    logo.hostname === project.hostname &&
    logo.pathname.startsWith(BRANDING_PATH) &&
    logo.username === "" &&
    logo.password === "" &&
    logo.port === "" &&
    !logo.search &&
    !logo.hash
  );
}
