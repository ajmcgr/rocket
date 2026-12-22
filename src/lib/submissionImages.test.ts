import { describe, expect, it } from "vitest";
import {
  submissionImageSource,
  submissionStorageOrigins,
} from "../../supabase/functions/_shared/submissionImages";

const canonical = "https://project.supabase.co";
const origins = submissionStorageOrigins(canonical);
const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const website = "https://app.example.org/tool";
const upload = (origin: string, id = owner) =>
  `${origin}/storage/v1/object/public/rocket-images/${id}/app-submissions/1a2b3c.png`;

describe("submission image sources", () => {
  it("accepts same-site HTTPS and website subdomains, including www normalization", () => {
    for (const url of [
      "https://app.example.org/brand-mark.webp",
      "https://www.app.example.org/icon.png",
      "https://cdn.app.example.org/logo.png",
    ]) expect(submissionImageSource(url, website, origins, owner)).toBe("website");
  });

  it("accepts Rocket uploads from both the custom and canonical API domains", () => {
    for (const origin of origins)
      expect(submissionImageSource(upload(origin), website, origins, owner)).toBe("upload");
    expect(submissionImageSource(
      `${origins[1]}/storage/v1/object/public/rocket-images/${owner}/brand/logo.webp`,
      website, origins, owner,
    )).toBe("upload");
  });

  it("checks the uploading account at publication while allowing an anonymous preview", () => {
    expect(submissionImageSource(upload(origins[1], other), website, origins)).toBe("upload");
    expect(() => submissionImageSource(upload(origins[1], other), website, origins, owner))
      .toThrow("from your account");
  });

  it("rejects unrelated domains, host spoofing and unauthorized storage paths", () => {
    for (const url of [
      "https://app.example.org.evil.org/logo.png",
      "https://evilapp.example.org/logo.png",
      "https://other.example.org/logo.png",
      "http://app.example.org/logo.png",
      upload("https://other.supabase.co"),
      `${origins[1]}/storage/v1/object/public/other-bucket/${owner}/app-submissions/logo.png`,
      `${origins[1]}/storage/v1/object/public/rocket-images/${owner}/brand/logo.svg`,
    ]) expect(() => submissionImageSource(url, website, origins, owner)).toThrow();
  });
});
