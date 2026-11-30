// tools/pitch/three-bundle.mjs: the page's three.js is one file made from the names pitch/paint/*.js uses (r187, one copy).
// Fails if the page uses a THREE name three has no export of (the build says which).
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import * as three from "three";

import { ADDONS, entry, namesUsed, threeBundle } from "./three-bundle.mjs";

const root = join(import.meta.dirname, "..", "..");

test("every THREE name the paint parts use is in three r187 or in ADDONS", () => {
  const names = namesUsed(join(root, "pitch/paint"));
  assert.ok(names.includes("WebGLRenderer") && names.includes("EffectComposer"));
  const known = new Set(Object.keys(three));
  assert.doesNotThrow(() => entry(names, known));
  for (const a of Object.keys(ADDONS))
    assert.ok(names.includes(a), `${a} in ADDONS is not used any more`);
});

test("a name three has no export of fails the build with that name", () => {
  assert.throws(
    () => entry(["Mesh", "sRGBEncoding"], new Set(Object.keys(three))),
    /THREE\.sRGBEncoding, which three r187 has no export of/,
  );
});

test("the bundle is one file, named by its content, that imports nothing", async () => {
  const { code, name } = await threeBundle(root);
  assert.match(name, /^three\.[0-9a-f]{10}\.js$/);
  assert.match(code, /export\s*\{/);
  assert.doesNotMatch(
    code,
    /\bimport\s*[("'{]/,
    "the bundle imports nothing: it is the whole of it",
  );
  assert.ok(code.length < 900_000, `the bundle grew to ${code.length} bytes`);
});
