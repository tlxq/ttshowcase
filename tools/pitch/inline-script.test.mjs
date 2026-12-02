// The walks and pitch checks run under the page's own CSP, which allows no inline script (#109). A script the test
// puts into the page as a tag (page.addScriptTag with a path or content, a made <script> element, <script> in HTML)
// is blocked there, and the walk goes red for the test's sake, not the site's (the night walk 11-26: axe by
// addScriptTag). Test code goes in through the test runner instead: page.evaluate or page.addInitScript.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..");

// every way a test script can land in the page as an inline script; addScriptTag({url}) loads a file and stays allowed
export function inlineInjections(src) {
  const found = [];
  for (const m of src.matchAll(/\.addScriptTag\s*\(([^)]*)\)/g))
    if (!/^\s*\{\s*url\s*:/.test(m[1])) found.push(m[0]);
  for (const m of src.matchAll(/createElement\s*\(\s*['"`]script['"`]/gi)) found.push(m[0]);
  for (const m of src.matchAll(/<script[\s>]/gi)) found.push(m[0]);
  return found;
}

// the scripts playwright-cli runs against the page (Node-side build tools are .mjs and are not scanned)
const browserScripts = () =>
  ["tools/walk", "tools/pitch", "tools/pitch/checks"].flatMap((dir) =>
    readdirSync(join(root, dir))
      .filter((f) => f.endsWith(".js"))
      .map((f) => join(dir, f)),
  );

test("finds each way a test script lands in the page as inline script", () => {
  assert.deepEqual(inlineInjections("await page.addScriptTag({path:'__AXE__'});"), [
    ".addScriptTag({path:'__AXE__'})",
  ]);
  assert.equal(inlineInjections("page.addScriptTag({ content: 'x()' })").length, 1);
  assert.equal(
    inlineInjections("const s = document.createElement('script'); s.textContent = x;").length,
    1,
  );
  assert.equal(inlineInjections("el.innerHTML = '<script>x()</script>'").length, 1);
});

test("leaves the ways the CSP allows alone", () => {
  assert.deepEqual(inlineInjections("await page.evaluate(__AXE_SOURCE__);"), []);
  assert.deepEqual(inlineInjections("await page.addInitScript(() => { window.__x = 1; });"), []);
  assert.deepEqual(inlineInjections("await page.addScriptTag({ url: '/axe.min.js' });"), []);
  assert.deepEqual(inlineInjections("document.querySelectorAll('script[src]')"), []);
});

test("no walk or pitch check puts an inline script into the page", () => {
  const files = browserScripts();
  assert.ok(
    files.includes("tools/walk/a11y.js") && files.includes("tools/walk/speed.js"),
    "the walk scripts were not found",
  );
  const bad = files.flatMap((f) =>
    inlineInjections(readFileSync(join(root, f), "utf8")).map((m) => `${f}: ${m}`),
  );
  assert.deepEqual(bad, [], "the page's CSP blocks these; use page.evaluate or page.addInitScript");
});
