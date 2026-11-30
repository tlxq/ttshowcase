// tools/pitch/coverage.mjs: coverage offsets to paint parts, the guard against the map, and the measured file held against the map.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  checkOf,
  guard,
  layout,
  measure,
  partsTouched,
  RECORDED,
  splitResult,
  touchedBy,
} from "./coverage.mjs";
import { wrap } from "./wrap.mjs";

const root = join(import.meta.dirname, "..", "..");
const names = readFileSync(join(root, "tools/pitch/run.sh"), "utf8")
  .match(/^names="([^"]+)"/m)[1]
  .split(" ");
const order = readFileSync(join(root, "pitch/paint/order.txt"), "utf8").split("\n").filter(Boolean);
const realParts = order.map((name) => ({
  name,
  text: readFileSync(join(root, "pitch/paint", name), "utf8"),
}));

const small = [
  { name: "a.js", text: "// part a starts here with enough words\nfunction a() {}\n" },
  { name: "b.js", text: "// part b starts here with enough words\nfunction b() {}\n" },
  { name: "c.js", text: "// part c starts here with enough words __FILLED_BY_BUILD__\n" },
];
const built = (parts) => parts.map((p) => p.text.replace(/__[A-Z_]{3,}__/g, "x")).join("");

test("a function's offset belongs to the part its text starts in", () => {
  const script = built(small);
  const lay = layout(script, small);
  assert.deepEqual(
    lay.parts.map((p) => p.name),
    ["a.js", "b.js", "c.js"],
  );
  assert.equal(lay.parts[0].start, 0);
  assert.equal(lay.parts[2].end, script.length);
  const inB = script.indexOf("function b");
  assert.deepEqual([...partsTouched(lay, [inB])], ["pitch/paint/b.js"]);
  assert.deepEqual([...partsTouched(lay, [0, inB])].sort(), [
    "pitch/paint/a.js",
    "pitch/paint/b.js",
  ]);
  assert.equal(partsTouched(lay, []).size, 0);
});

test("a script that does not hold the parts in order is not the paint script", () => {
  assert.equal(layout(built([small[1], small[0], small[2]]), small), null);
  assert.equal(layout("var other = 1;", small), null);
});

test("the real parts are found in order, however the build fills their words", () => {
  const lay = layout(built(realParts), realParts);
  assert.deepEqual(
    lay.parts.map((p) => p.name),
    order,
  );
  for (const p of lay.parts) assert.ok(p.end > p.start, p.name);
});

test("a check's coverage becomes the parts and pictures it touched", () => {
  const script = built(small);
  const lay = layout(script, small);
  const cov = {
    scripts: { [script.length]: [script.indexOf("function b")], 5: [0] },
    assets: ["/assets/start/a.webp?x=1", "/projects/y.webp", "/assets/env.jpg"],
  };
  assert.deepEqual(
    [...touchedBy(cov, lay)].sort(),
    ["pitch/assets/env.jpg", "pitch/assets/start/a.webp", "pitch/paint/b.js"],
    "a script of another length is not the paint script",
  );
  const m = measure(
    { "tour-desktop": cov, "tour-phone": cov, "garage-phone": { assets: ["/assets/env.jpg"] } },
    lay,
  );
  assert.deepEqual(m.files["pitch/assets/env.jpg"], ["garage", "tour"]);
  assert.deepEqual(m.files["pitch/paint/b.js"], ["tour"]);
  assert.equal(checkOf("tour-phone"), "tour");
});

test("the guard names the file and the check when a check used a file the map does not link it to", () => {
  const map = {
    groups: {},
    ignore: [],
    all: [],
    map: [{ match: "pitch/paint/60-pick.js", checks: ["pickspot"], why: "the pick moment" }],
  };
  const seen = (files) => ({ checks: ["pickspot", "garage", "tour"], files });
  assert.deepEqual(guard(seen({ "pitch/paint/60-pick.js": ["pickspot"] }), names, map), []);
  const lines = guard(seen({ "pitch/paint/60-pick.js": ["pickspot", "garage"] }), names, map);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /garage/);
  assert.match(lines[0], /pitch\/paint\/60-pick\.js/);
  // "all" counts as linked
  const shared = { ...map, all: [{ match: "pitch/paint/60-pick.js", why: "shared" }], map: [] };
  assert.deepEqual(guard(seen({ "pitch/paint/60-pick.js": ["garage"] }), names, shared), []);
  // a file in no list runs every check, so it is linked to all
  assert.deepEqual(
    guard(seen({ "pitch/paint/zz.js": ["garage"] }), names, { ...map, map: [] }),
    [],
  );
});

test("a picture most checks fetched is left to the map, a picture few fetched is not", () => {
  const map = {
    groups: {},
    ignore: [],
    all: [],
    map: [{ match: "pitch/assets/*.webp", checks: ["tour"], why: "the walk" }],
  };
  const four = ["garage", "tour", "site", "waits"];
  const files = { "pitch/assets/a.webp": ["garage", "site", "waits"] };
  assert.deepEqual(
    guard({ checks: four, files }, names, map),
    [],
    "three of four: a background fetch",
  );
  assert.equal(guard({ checks: [...four, "x", "y", "z", "w"], files }, names, map).length, 3);
});

test("the result line comes back without its coverage", () => {
  const inner = { errs: [], a: 1, cov: { scripts: {}, assets: ["/assets/x.webp"] } };
  const line = JSON.stringify(JSON.stringify(inner));
  const r = splitResult(line);
  assert.deepEqual(r.cov, inner.cov);
  assert.equal(r.line, JSON.stringify(JSON.stringify({ errs: [], a: 1 })));
  assert.deepEqual(splitResult("not json"), { line: "not json", cov: null });
  assert.ok(r.line.startsWith('"{\\"errs\\":[],'), "run.sh still sees a clean line");
});

test("a covering wrap is valid, and a plain wrap carries no coverage", () => {
  const body = "async page => JSON.stringify({ errs: [] })";
  assert.doesNotThrow(() => new Function(`return (${wrap(body, undefined, true)})`));
  assert.ok(wrap(body, undefined, true).includes("startPreciseCoverage"));
  assert.ok(!wrap(body).includes("Profiler"));
});

test("the map links every file the last whole run measured to the checks that touched it", () => {
  if (!existsSync(RECORDED)) return; // recorded by: node tools/pitch/coverage.mjs record
  const measured = JSON.parse(readFileSync(RECORDED, "utf8"));
  assert.ok(Object.keys(measured.files).length > 10, "the record holds the measurement");
  for (const c of [...measured.checks, ...Object.values(measured.files).flat()])
    assert.ok(names.includes(c), c);
  assert.deepEqual(guard(measured, names), []);
});
