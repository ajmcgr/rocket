import { parsePublicUrl } from "./appIngestion.ts";

export type SubmissionImageSource = "website" | "upload";

// The public Supabase custom domain is also the origin used by the web client.
// Keep the project's canonical API origin for already-saved image URLs.
export const submissionStorageOrigins = (supabaseUrl: string) => [
  new URL(supabaseUrl).origin,
  "https://mcp.tryrocket.ai",
];

export function submissionImageSource(
  candidate: string,
  website: string,
  storageOrigins: readonly string[],
  ownerId?: string,
): SubmissionImageSource {
  const image = parsePublicUrl(candidate);
  if (image.protocol !== "https:")
    throw new Error("Images must use HTTPS");

  if (storageOrigins.includes(image.origin)) {
    const match = image.pathname.match(
      /^\/storage\/v1\/object\/public\/rocket-images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$/i,
    );
    if (!match || (ownerId && match[1].toLowerCase() !== ownerId.toLowerCase()))
      throw new Error("Upload this image to Rocket from your account");
    return "upload";
  }

  const websiteHost = parsePublicUrl(website).hostname.replace(/^www\./, "");
  const imageHost = image.hostname.replace(/^www\./, "");
  if (imageHost !== websiteHost && !imageHost.endsWith(`.${websiteHost}`))
    throw new Error("Use an HTTPS image from your app website or upload it to Rocket");
  return "website";
}
