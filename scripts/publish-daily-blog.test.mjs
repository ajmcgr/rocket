import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const publisher = fileURLToPath(new URL("./publish-daily-blog.mjs", import.meta.url));

function runPublisher(alwaysInvalid = false) {
  const cwd = mkdtempSync(join(tmpdir(), "rocket-blog-publisher-"));
  const articlePath = join(cwd, "src/content/articles.ts");
  const coverPath = join(cwd, "public/blog-covers");
  const preloadPath = join(cwd, "mock-gemini.mjs");
  mkdirSync(join(cwd, "src/content"), { recursive: true });
  writeFileSync(articlePath, "export const articles: Article[] = [\n];\n");
  writeFileSync(preloadPath, `let calls = 0;
globalThis.fetch = async (_url, options) => {
  calls += 1;
  const prompt = JSON.parse(options.body).contents[0].parts[0].text;
  if (calls > 1 && !prompt.includes("previous response was rejected: Gemini returned 500 words")) {
    throw new Error("Retry did not include the word-count feedback");
  }
  const words = ${alwaysInvalid ? "500" : "calls === 1 ? 500 : 800"};
  const article = {
    title: "A useful app launch guide", slug: "useful-app-launch-guide",
    excerpt: "Practical steps for launching an independent app.",
    category: "Launch & Distribution", tags: ["launch", "apps"],
    body: Array(words).fill("guidance").join(" "),
  };
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(article) }] } }] }) };
};
`);
  const result = spawnSync(process.execPath, ["--import", preloadPath, publisher], {
    cwd,
    env: { ...process.env, GEMINI_API_KEY: "test-key", BLOG_PUBLISH_DATE: "2026-12-16" },
    encoding: "utf8",
  });
  return { cwd, articlePath, coverPath, result };
}

test("the publisher retries a short article and writes only the valid result", () => {
  const run = runPublisher();
  try {
    assert.equal(run.result.status, 0, run.result.stderr);
    assert.match(run.result.stderr, /attempt 1\/4 rejected: Gemini returned 500 words/);
    assert.match(readFileSync(run.articlePath, "utf8"), /date: "2026-12-16"/);
    assert.equal(readdirSync(run.coverPath).length, 1);
  } finally {
    rmSync(run.cwd, { recursive: true, force: true });
  }
});

test("the publisher stops after four invalid articles without writing a post", () => {
  const run = runPublisher(true);
  try {
    assert.notEqual(run.result.status, 0);
    assert.match(run.result.stderr, /after 4 attempts/);
    assert.equal(readFileSync(run.articlePath, "utf8"), "export const articles: Article[] = [\n];\n");
  } finally {
    rmSync(run.cwd, { recursive: true, force: true });
  }
});
