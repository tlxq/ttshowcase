// tools/pitch/wrap.mjs: the checks need no network (S-flake, 11-27). Fails if a three.js file the page asks jsDelivr for has no
// local copy, if the wrapper stops answering them, lets another outside request through, or stops failing the check for it.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { CDN, VENDOR, wrap } from "./wrap.mjs";

const root = join(import.meta.dirname, "..", "..");

test("every three.js file the pitch page loads has its copy in tools/pitch/vendor", () => {
  const html = readFileSync(join(root, "pitch/paint.src.html"), "utf8");
  const urls = [...html.matchAll(/<script src="(https:\/\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(urls.length >= 8, "the page's CDN scripts were not found");
  for (const u of urls) {
    assert.ok(
      u.startsWith(CDN),
      `${u} is not from the pinned three.js folder the checks answer for`,
    );
    assert.ok(existsSync(join(VENDOR, u.split("/").pop())), `no local copy of ${u}`);
  }
});

// a fake page: collects the context route, then lets the test send requests through it
function fake(script) {
  let match, handler;
  const page = { context: () => ({ route: async (m, h) => ((match = m), (handler = h)) }) };
  const request = async (url) => {
    const u = new URL(url);
    if (!match(u)) return { passed: true };
    const r = { url: () => url };
    return new Promise((resolve) =>
      handler({
        request: () => r,
        fulfill: (o) => resolve({ fulfilled: o }),
        abort: (why) => resolve({ aborted: why }),
      }),
    );
  };
  const run = async () => eval(wrap(script))(page);
  return { run, request };
}

test("the wrapper answers three.js from disk, stops any other outside request and fails the run for it", async () => {
  const f = fake("async page => { await globalThis.__go(); return JSON.stringify({ errs: [] }); }");
  let seen = {};
  globalThis.__go = async () => {
    seen.three = await f.request(CDN + "build/three.min.js");
    seen.bloom = await f.request(CDN + "examples/js/postprocessing/UnrealBloomPass.js?x=1");
    seen.local = await f.request("http://127.0.0.1:8000/paint.html");
    seen.data = await f.request("data:text/plain,hi");
    seen.other = await f.request("https://fonts.googleapis.com/css");
    seen.pin = await f.request("https://cdn.jsdelivr.net/npm/three@0.150.0/build/three.min.js");
  };
  const res = JSON.parse(await f.run());
  assert.equal(seen.three.fulfilled.path, join(VENDOR, "three.min.js"));
  assert.ok(existsSync(seen.three.fulfilled.path));
  assert.equal(seen.bloom.fulfilled.path, join(VENDOR, "UnrealBloomPass.js"));
  assert.ok(seen.local.passed && seen.data.passed, "this PC's own pages are left alone");
  assert.equal(seen.other.aborted, "blockedbyclient");
  assert.equal(seen.pin.aborted, "blockedbyclient", "another version is not the pinned one");
  assert.deepEqual(res.errs, [
    "a check made an outside request: https://fonts.googleapis.com/css https://cdn.jsdelivr.net/npm/three@0.150.0/build/three.min.js",
  ]);
});

test("a pinned three.js file with no copy here is an outside request, named in the result, and does not throw", async () => {
  const f = fake("async page => { await globalThis.__go(); return JSON.stringify({ errs: [] }); }");
  let seen;
  globalThis.__go = async () => {
    seen = await f.request(CDN + "examples/js/postprocessing/NoSuchPass.js");
  };
  const res = JSON.parse(await f.run());
  assert.equal(seen.aborted, "blockedbyclient");
  assert.deepEqual(res.errs, [
    "a check made an outside request: " + CDN + "examples/js/postprocessing/NoSuchPass.js",
  ]);
});

test("an outside request is named even when the check throws or returns something that is not a result", async () => {
  for (const [body, then] of [
    ["throw new Error('boom')", /the check stopped with: boom/],
    ["return 'plain text'", /not a result: plain text/],
    ["return JSON.stringify({ ok: true })", /not a result: \{"ok":true\}/],
    ["return undefined", /not a result/],
  ]) {
    const f = fake("async page => { await globalThis.__go(); " + body + "; }");
    globalThis.__go = async () => {
      await f.request("https://example.com/x.js");
    };
    const res = JSON.parse(await f.run());
    assert.equal(res.errs[0], "a check made an outside request: https://example.com/x.js", body);
    assert.match(res.errs[1], then, body);
  }
});

test("without an outside request a throw is the check's own and a plain result is left alone", async () => {
  await assert.rejects(fake("async page => { throw new Error('boom'); }").run(), /boom/);
  assert.equal(await fake("async page => 'plain text'").run(), "plain text");
});

test("a check that made no outside request keeps its own result", async () => {
  const f = fake("async page => JSON.stringify({ errs: ['its own'], n: 1 })");
  assert.equal(await f.run(), JSON.stringify({ errs: ["its own"], n: 1 }));
});

test("a script that ends in a // comment still wraps", async () => {
  const f = fake("async page => JSON.stringify({ errs: [] }) // the end");
  assert.equal(await f.run(), '{"errs":[]}');
});

test("the runners use the wrapper and the one set of stand-in numbers", () => {
  for (const f of ["tools/pitch/run.sh", "tools/pitch/sheet.sh"]) {
    const sh = readFileSync(join(root, f), "utf8");
    assert.match(sh, /node tools\/pitch\/wrap\.mjs/, `${f} no longer wraps its script`);
    assert.match(sh, /standin-numbers\.json/, `${f} has its own numbers`);
  }
  assert.doesNotMatch(
    readFileSync(join(root, "tools/pitch/sheet.sh"), "utf8"),
    /--body='\{\}'/,
    "the sheet routes an empty answer again",
  );
  const epa = readFileSync(join(root, "tools/pitch/checks/epanums.js"), "utf8");
  assert.match(epa, /const full = __STANDIN__/);
  const nums = JSON.parse(readFileSync(join(root, "tools/pitch/standin-numbers.json"), "utf8"));
  assert.deepEqual(
    Object.keys(nums),
    ["dot", "ttoolbox", "tthermal", "epa", "rvf"],
    "the sheet feeds every wall the same numbers",
  );
  assert.deepEqual(Object.keys(nums.epa), ["commits", "merged", "tests", "migrations"]);
  assert.deepEqual(Object.keys(nums.rvf), ["commits", "merged"]);
});

test("tipBucket waits for the full bucket (readyAt), not just a bucket on screen, then clicks it", async () => {
  let waited, clicked;
  const page = {
    context: () => ({ route: async () => {} }),
    waitForFunction: async (fn, arg, o) => (
      (waited = { src: String(fn), timeout: o.timeout }),
      { jsonValue: async () => ({ x: 5, y: 7 }) }
    ),
    mouse: { click: async (x, y) => (clicked = [x, y]) },
  };
  const out = await eval(
    wrap("async page => { await tipBucket(page); return JSON.stringify({ errs: [] }); }"),
  )(page);
  assert.deepEqual(JSON.parse(out).errs, []);
  assert.match(
    waited.src,
    /dataset\.readyAt/,
    "before readyAt a click only skips the intro's film",
  );
  assert.ok(waited.timeout >= 30000, "the intro's film runs about 11 s before the bucket is full");
  assert.deepEqual(clicked, [5, 7]);
});

test("every page script that taps the bucket waits for it to be full first (F-SHEET: the sheet clicked at 3.5 s and showed only the start)", () => {
  const dir = join(root, "tools/pitch");
  const files = [
    "sheet.js",
    ...readdirSync(join(dir, "checks"))
      .filter((f) => f.endsWith(".js"))
      .map((f) => `checks/${f}`),
  ];
  for (const f of files) {
    const src = readFileSync(join(dir, f), "utf8");
    assert.doesNotMatch(
      src,
      /bucketAt\(\)\)\.then/,
      `${f} clicks the bucket without waiting for the intro to fill it`,
    );
  }
  assert.match(readFileSync(join(dir, "sheet.js"), "utf8"), /await bucketFull\(page\)/);
});

// A check that is not about the start may skip the film (tipBucket(page, { film: false })). Only on the page's own ?intro=old start, and only after the
// state the film's seconds give a visitor: every file in, every shader built.
test("tipBucket(page, { film: false }) needs the no-film page, then waits for the files and the shaders before the full bucket", async () => {
  const waits = [];
  const mk = (url) => ({
    context: () => ({ route: async () => {} }),
    url: () => url,
    waitForFunction: async (fn) => (
      waits.push(String(fn)),
      { jsonValue: async () => ({ x: 1, y: 2 }) }
    ),
    mouse: { click: async () => {} },
  });
  const script =
    "async page => { await tipBucket(page, { film: false }); return JSON.stringify({ errs: [] }); }";
  await assert.rejects(
    eval(wrap(script))(mk("http://127.0.0.1:1/paint.html?hour=23")),
    /needs the page opened with noFilm\(url\)/,
  );
  assert.equal(waits.length, 0, "it must not wait on a page that still plays the film");
  const ok = JSON.parse(
    await eval(wrap(script))(mk("http://127.0.0.1:1/paint.html?hour=23&intro=old")),
  );
  assert.deepEqual(ok.errs, []);
  assert.match(waits[0], /complete\("start"\)[\s\S]*complete\("walk"\)[\s\S]*warmDrained/);
  assert.match(waits[1], /dataset\.readyAt/, "then the same full-bucket wait as with the film");
});

test("noFilm adds the page's own ?intro=old to a url with or without a query", async () => {
  const f = fake(
    "async page => JSON.stringify({ errs: [], a: noFilm('http://x/paint.html'), b: noFilm('http://x/paint.html?hour=23') })",
  );
  const res = JSON.parse(await f.run());
  assert.equal(res.a, "http://x/paint.html?intro=old");
  assert.equal(res.b, "http://x/paint.html?hour=23&intro=old");
});

test("a check skips the film on every page it opens, and the checks about the start keep it", () => {
  const dir = join(root, "tools/pitch/checks");
  const skipping = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".js"))) {
    const src = readFileSync(join(dir, f), "utf8");
    if (!/film: false/.test(src)) continue;
    skipping.push(f.replace(".js", ""));
    const bare = src.match(/(goto|open)\('__URL__[^']*'/g) || [];
    assert.deepEqual(bare, [], `${f} skips the film for the bucket but opens a page with the film`);
  }
  for (const keep of [
    "startbytes",
    "startreveal",
    "startslow",
    "startfail",
    "startfilm",
    "startclick",
    "startkey",
    "startload",
    "streetup",
    "lateload",
    "lateabort",
    "fall",
    "waits",
    "endwaits",
    "tagsfull",
    "contrast",
    "reduced",
  ]) {
    assert.ok(
      !skipping.includes(keep),
      `${keep} is about the start, the loading or the frame speed: it keeps the film`,
    );
  }
  assert.ok(skipping.length >= 10, "the checks that skip the film were not found");
});
