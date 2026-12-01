import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPath, config, policyFor, STRICT_CSP } from "../../middleware.ts";

test("encoded or dotted addresses are the address Vercel's file server reads", () => {
  assert.equal(cleanPath("/showcase"), "/showcase");
  assert.equal(cleanPath("/%73howcase"), "/showcase");
  assert.equal(cleanPath("/%2573howcase"), "/showcase");
  assert.equal(cleanPath("/./showcase"), "/showcase");
  assert.equal(cleanPath("/a/../showcase"), "/showcase");
  assert.equal(cleanPath("/showcase%2Ehtml"), "/showcase.html");
  assert.equal(cleanPath("/%E0%A4%A"), "/%E0%A4%A"); // a broken escape stays as it is, never a crash
});

test("the matcher sends every page request through, but not plain assets", () => {
  const re = new RegExp("^" + config.matcher[0]! + "$");
  for (const p of [
    "/",
    "/showcase",
    "/%73howcase",
    "/showcase.html",
    "/privacy",
    "/admin",
    "/no-such-page",
  ]) {
    assert.ok(re.test(p), p);
  }
  for (const p of [
    "/_next/static/chunks/a.js",
    "/share.jpg",
    "/icon.svg",
    "/fonts/a.woff2",
    "/three.abc.js",
  ]) {
    assert.ok(!re.test(p), p);
  }
});

test("each page gets its own policy; an address without a page gets the 404 page's", () => {
  const m = { "/": "front", "/privacy": "privacy", "/showcase": "walk", default: "404" };
  assert.equal(policyFor("/", m), "front");
  assert.equal(policyFor("/privacy", m), "privacy");
  assert.equal(policyFor("/privacy/", m), "privacy");
  assert.equal(policyFor("/%70rivacy", m), "privacy");
  assert.equal(policyFor("/showcase", m), "walk");
  assert.equal(policyFor("/%73howcase", m), "walk");
  assert.equal(policyFor("/nope", m), "404");
  assert.equal(policyFor("/default", m), "404");
  assert.equal(policyFor("/__proto__", m), "404");
});

test("no manifest: the strictest policy, with no inline scripts", () => {
  assert.equal(policyFor("/", null), STRICT_CSP);
  assert.doesNotMatch(STRICT_CSP, /unsafe-inline/);
  assert.match(STRICT_CSP, /frame-ancestors 'none'/);
});
