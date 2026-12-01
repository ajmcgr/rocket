import { describe, expect, it } from "vitest";
import { faqSections } from "./rocketFaq";

const questions = faqSections.flatMap((section) => section.questions);
const answer = (fragment: string) =>
  questions.find(({ q }) => q.includes(fragment))?.a ?? "";

describe("Rocket FAQ content", () => {
  it("keeps section anchors and questions unique", () => {
    expect(new Set(faqSections.map(({ id }) => id)).size).toBe(
      faqSections.length,
    );
    expect(new Set(questions.map(({ q }) => q)).size).toBe(questions.length);
    expect(questions.length).toBeGreaterThanOrEqual(90);
    for (const featured of [
      "What is Rocket?",
      "Are all apps on Rocket reviewed or recommended?",
      "How do Rankings work?",
      "How do I add my app?",
      "Does claiming my app verify that I own it?",
      "Can I buy every app through Rocket?",
    ])
      expect(questions.some(({ q }) => q === featured)).toBe(true);
  });

  it("links only to real public or account routes", () => {
    const routes = new Set([
      "/sell",
      "/marketplace",
      "/pricing",
      "/submit",
      "/docs",
      "/advertise",
      "/settings",
      "/contact",
      "/terms",
      "/privacy",
    ]);
    const links = questions.flatMap(({ a }) =>
      [...a.matchAll(/\[[^\]]+\]\((\/[^)]+)\)/g)].map((match) => match[1]),
    );
    expect(links.length).toBeGreaterThan(15);
    for (const link of links) expect(routes.has(link)).toBe(true);
  });

  it("distinguishes acquisition fees and provider limitations", () => {
    const examples = answer("closing fees look like");
    for (const price of ["$1,000", "$10,000", "$50,000", "$100,000"])
      expect(examples).toContain(price);
    expect(examples).toContain("$49.50 per party");
    expect(answer("acquisition closing fee")).toContain("$99 combined minimum");
    expect(answer("Is live acquisition escrow")).toContain(
      "have not been verified",
    );
    expect(answer("5% Buy with Rocket fee")).toContain("separate");
  });

  it("states the domain gate and explicit seller publication step", () => {
    expect(answer("How do I sell my app")).toContain(
      "explicitly choose Publish listing",
    );
    expect(answer("How do I sell my app")).toContain("verify its domain");
    expect(answer("How does domain verification")).toContain(
      "not proof of legal title",
    );
  });
});
