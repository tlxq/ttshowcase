// tools/pitch/pick.mjs and check-map.json: which pitch checks a changed file can affect. A map that is too small lets a
// break through; one that is too big costs the minutes it was made to save, so the map is proven against the files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { changedFiles, loadMap, matches, passName, pick, say } from "./pick.mjs";

const root = join(import.meta.dirname, "..", "..");
const names = readFileSync(join(root, "tools/pitch/run.sh"), "utf8")
  .match(/^names="([^"]+)"/m)[1]
  .split(" ");
const START = [
  "startbytes",
  "startreveal",
  "startslow",
  "startfail",
  "startfilm",
  "startclick",
  "startkey",
  "startload",
];

test("a start-only change picks the start checks and leaves the garage and the front out", () => {
  const r = pick(["pitch/paint/25-earth.js"], names);
  assert.equal(r.mode, "some");
  for (const n of START) assert.ok(r.checks.includes(n), n);
  for (const n of ["garage", "site", "front", "frontpace", "tagit", "epanums"])
    assert.ok(!r.checks.includes(n), `${n} does not need the earth`);
  assert.ok(r.checks.length < names.length / 2);
});

test("a garage-only change picks the garage checks, not the start", () => {
  const r = pick(["pitch/assets/toolbox_2.webp"], names);
  assert.equal(r.mode, "some");
  assert.ok(r.checks.includes("garage"));
  assert.ok(r.checks.includes("lateload"));
  for (const n of START) assert.ok(!r.checks.includes(n), n);
});

test("a file the map does not know picks every check", () => {
  const r = pick(["pitch/assets/new-thing.webp"], names);
  assert.equal(r.mode, "all");
  assert.deepEqual(r.checks, names);
  assert.match(say(r, names, 1), /is not in the map/);
});

test("a shared file picks every check, also beside a small change", () => {
  for (const f of [
    "pitch/paint/00-setup.js",
    "pitch/paint/00-loader.js",
    "tools/pitch/build.mjs",
    "src/design/tokens.css",
    "tools/pitch/run.sh",
    "tools/pitch/wrap.mjs",
    "tools/pitch/check-map.json",
    "tools/pitch/pick.mjs",
  ]) {
    assert.equal(pick([f], names).mode, "all", f);
    assert.match(pick([f], names).why, /is shared:/, `${f} is named as shared, not as unknown`);
    assert.equal(
      pick(["pitch/paint/85-stripe.js", f], names).mode,
      "all",
      `${f} beside a small one`,
    );
  }
});

test("a change to a check's own file picks that check, alone", () => {
  const r = pick(["tools/pitch/checks/contrast.js"], names);
  assert.equal(r.mode, "some");
  assert.deepEqual(r.checks, ["contrast"]);
  assert.deepEqual(
    pick(["tools/pitch/checks/garage.js", "tools/pitch/checks/site.js"], names).checks,
    ["site", "garage"].sort((a, b) => names.indexOf(a) - names.indexOf(b)),
  );
  assert.equal(
    pick(["tools/pitch/checks/nothere.js"], names).mode,
    "all",
    "a check run.sh does not list",
  );
});

test("a change nothing in the pitch uses runs nothing", () => {
  const r = pick(
    ["docs/design.md", "app/page.tsx", "tools/pitch/pick.test.mjs", "CLAUDE.md"],
    names,
  );
  assert.equal(r.mode, "none");
  assert.match(say(r, names, 4), /^Nothing to run: 4 changed files/);
  assert.equal(pick([], names).mode, "none");
});

test("the checks come out in run.sh's order, once each", () => {
  const r = pick(["pitch/paint/10-stickers.js", "pitch/paint/85-stripe.js"], names);
  assert.deepEqual(
    r.checks,
    names.filter((n) => r.checks.includes(n)),
  );
  assert.equal(new Set(r.checks).size, r.checks.length);
});

test("a part of the set never gets the whole set's pass name", () => {
  const part = pick(["pitch/paint/85-stripe.js"], names);
  const other = pick(["pitch/paint/25-earth.js"], names);
  assert.notEqual(passName(part), "pitch");
  assert.notEqual(passName(part), passName(other));
  assert.equal(
    passName(part),
    passName(pick(["pitch/assets/stripe/x.webp"], names)),
    "same checks, same name",
  );
  assert.equal(passName(pick(["pitch/paint/00-setup.js"], names)), "pitch");
});

test("the line says how many checks and why", () => {
  const r = pick(["pitch/paint/85-stripe.js"], names);
  assert.match(
    say(r, names, 1),
    /^Running 2 of 40 checks for 1 changed file \(pitch\/paint\/85-stripe\.js: .*\)\. The whole set: run\.sh --all$/,
  );
});

test("file patterns", () => {
  assert.ok(matches("pitch/assets/stencil/", "pitch/assets/stencil/s01.webp"));
  assert.ok(matches("pitch/assets/street_*", "pitch/assets/street_glyphs.webp"));
  assert.ok(!matches("pitch/assets/street_*", "pitch/assets/street_/x"));
  assert.ok(!matches("*.md", "docs/a.mdx"));
  assert.ok(matches("*.md", "CLAUDE.md"));
  assert.ok(!matches("tools/pitch/run.sh", "tools/pitch/run.shx"));
});

test("the map names only real checks, and every check has a reason to run", () => {
  const map = loadMap();
  const everything = new Set();
  for (const r of map.map) {
    assert.ok(r.why && r.checks.length, r.match);
    const picked = pick([r.match.replace("*", "x")], names, map);
    assert.equal(picked.mode, "some", `${r.match} must not need the whole set`);
    for (const n of picked.checks) everything.add(n);
  }
  for (const r of [...map.ignore, ...map.all]) assert.ok(r.why, r.match);
  assert.equal(
    readdirSync(join(root, "tools/pitch/checks")).length,
    names.length,
    "run.sh lists every check file",
  );
  for (const n of names) assert.ok(everything.has(n), `${n} is picked by no file's rule`);
});

test("every file the pitch is built from is in the map, so nothing runs the whole set by accident", () => {
  const map = loadMap();
  const files = [
    ...readdirSync(join(root, "pitch/paint")).map((f) => `pitch/paint/${f}`),
    ...readdirSync(join(root, "pitch/assets")).map((f) => `pitch/assets/${f}`),
    "pitch/front.src.html",
    "pitch/paint.src.html",
    "pitch/pace.js",
    "pitch/sign-d.json",
  ];
  for (const f of files) {
    const known = [...map.all, ...map.map].some(
      (r) => matches(r.match, f) || matches(r.match, `${f}/`),
    );
    assert.ok(known, `${f} is in neither "all" nor "map" of check-map.json`);
  }
});

test("the changed files: the branch's commits, uncommitted edits and new files, against master", () => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
  );
  Object.assign(env, {
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@e.com",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@e.com",
  });
  const repo = mkdtempSync(join(tmpdir(), "pick-"));
  const git = (...a) => execFileSync("git", ["-C", repo, ...a], { env, encoding: "utf8" }).trim();
  try {
    git("init", "-q", "-b", "master");
    mkdirSync(join(repo, "pitch"));
    writeFileSync(join(repo, "pitch/a.js"), "1\n");
    writeFileSync(join(repo, "pitch/b.js"), "1\n");
    writeFileSync(join(repo, ".gitignore"), "ignored.txt\n");
    git("add", "-A");
    git("commit", "-qm", "base");
    assert.deepEqual(changedFiles(repo), [], "master itself: nothing changed");
    git("checkout", "-qb", "feat");
    writeFileSync(join(repo, "pitch/a.js"), "2\n");
    git("commit", "-qam", "one");
    writeFileSync(join(repo, "pitch/b.js"), "2\n"); // uncommitted
    writeFileSync(join(repo, "pitch/new.js"), "x\n"); // new
    writeFileSync(join(repo, "ignored.txt"), "x\n"); // ignored by git
    git("checkout", "-q", "master", "--", ".");
    assert.deepEqual(changedFiles(repo).sort(), ["pitch/new.js"], "back on master's files");
    git("checkout", "-q", "feat", "--", "pitch/a.js");
    assert.deepEqual(changedFiles(repo).sort(), ["pitch/a.js", "pitch/new.js"]);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
