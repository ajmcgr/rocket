import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blogCoverSvg } from "./blog-cover.mjs";

test("new articles receive visibly distinct gradient covers", () => {
  const first = blogCoverSvg({ title: "How to launch an app", slug: "launch-app", category: "Launch & Distribution", date: "2026-12-02", sequence: 19 });
  const second = blogCoverSvg({ title: "How to sell an app", slug: "sell-app", category: "Monetization", date: "2026-12-03", sequence: 20 });
  assert.notEqual(first, second);
  assert.notEqual(first.match(/<linearGradient id="wash"[^>]*>(.*?)<\/linearGradient>/)?.[1], second.match(/<linearGradient id="wash"[^>]*>(.*?)<\/linearGradient>/)?.[1]);
  assert.match(first, /How to launch an app<\/text>/);
  assert.match(second, /How to sell an app<\/text>/);
  assert.match(first, /2026-12-02<\/text>/);
  assert.doesNotMatch(first, /<rect x="382" y="175"/);
});

test("recent published posts use eight different versioned covers", () => {
  const source = readFileSync(new URL("../src/content/articles.ts", import.meta.url), "utf8");
  const paths = [...source.matchAll(/cover: "(\/blog-covers\/[^"]+-gradient-v1\.svg)"/g)].map((match) => match[1]);
  assert.equal(paths.length, 8);
  assert.equal(new Set(paths).size, paths.length);
  const covers = paths.map((path) => readFileSync(new URL(`../public${path}`, import.meta.url), "utf8"));
  assert.equal(new Set(covers).size, covers.length);
  const gradients = covers.map((cover) => cover.match(/<linearGradient id="wash"[^>]*>(.*?)<\/linearGradient>/)?.[1]);
  assert.equal(new Set(gradients).size, gradients.length);
});
