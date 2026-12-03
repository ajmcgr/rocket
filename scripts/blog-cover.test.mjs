import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blogCoverSvg } from "./blog-cover.mjs";

const visibleElements = (svg) => [...svg.matchAll(/<([a-z]+)\b/g)]
  .map((match) => match[1])
  .filter((name) => !["svg", "defs", "lineargradient", "stop"].includes(name));

test("future covers contain only a gradient and differ between posts", () => {
  const first = blogCoverSvg({ slug: "launch-app", sequence: 19 });
  const second = blogCoverSvg({ slug: "sell-app", sequence: 20 });
  const afterOnePaletteCycle = blogCoverSvg({ slug: "later-launch-app", sequence: 27 });
  assert.deepEqual(visibleElements(first), ["rect"]);
  assert.doesNotMatch(first, /<text\b|<line\b|<path\b|<circle\b|<ellipse\b|<metadata\b|<title\b|<desc\b/);
  assert.notEqual(first, second);
  assert.notEqual(first, afterOnePaletteCycle);
  const futureCovers = Array.from({ length: 256 }, (_, sequence) =>
    blogCoverSvg({ slug: `future-post-${sequence}`, sequence }));
  assert.equal(new Set(futureCovers).size, futureCovers.length);
});

test("every published post uses its own gradient-only cover", () => {
  const source = readFileSync(new URL("../src/content/articles.ts", import.meta.url), "utf8");
  const slugs = [...source.matchAll(/^    slug: "([^"]+)"/gm)].map((match) => match[1]);
  const paths = [...source.matchAll(/^    cover: "(\/blog-covers\/[^\"]+\.svg)"/gm)].map((match) => match[1]);
  assert.equal(paths.length, slugs.length);
  assert.equal(new Set(paths).size, paths.length);
  for (const [index, path] of paths.entries()) {
    assert.equal(path, `/blog-covers/${slugs[index]}-gradient-v3.svg`);
  }
  const covers = paths.map((path) => readFileSync(new URL(`../public${path}`, import.meta.url), "utf8"));
  assert.equal(new Set(covers).size, covers.length);
  for (const cover of covers) {
    assert.deepEqual(visibleElements(cover), ["rect"]);
    assert.doesNotMatch(cover, /<text\b|<line\b|<path\b|<circle\b|<ellipse\b|<metadata\b|<title\b|<desc\b/);
  }
  const gradients = covers.map((cover) => cover.match(/<linearGradient id="wash"[^>]*>.*?<\/linearGradient>/)?.[0]);
  assert.equal(new Set(gradients).size, gradients.length);
});
