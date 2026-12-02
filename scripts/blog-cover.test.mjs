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
});

test("recent published posts use eight distinct gradient-only covers", () => {
  const source = readFileSync(new URL("../src/content/articles.ts", import.meta.url), "utf8");
  const paths = [...source.matchAll(/cover: "(\/blog-covers\/[^\"]+-gradient-v2\.svg)"/g)].map((match) => match[1]);
  assert.equal(paths.length, 8);
  assert.equal(new Set(paths).size, paths.length);
  const covers = paths.map((path) => readFileSync(new URL(`../public${path}`, import.meta.url), "utf8"));
  assert.equal(new Set(covers).size, covers.length);
  for (const [index, cover] of covers.entries()) {
    assert.deepEqual(visibleElements(cover), ["rect"]);
    const previous = readFileSync(new URL(`../public${paths[index].replace("-gradient-v2.svg", "-gradient-v1.svg")}`, import.meta.url), "utf8");
    assert.equal(previous, cover);
  }
  const gradients = covers.map((cover) => cover.match(/<linearGradient id="wash"[^>]*>(.*?)<\/linearGradient>/)?.[1]);
  assert.equal(new Set(gradients).size, gradients.length);
});
