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
const FRAME = ["startbytes", "streetup", "lateload", "waits", "endwaits", "tagsfull", "frontpace"];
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
  const r = pick(["pitch/assets/intro/film.mp4"], names);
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
      pick(["pitch/assets/stripe/x.webp", f], names).mode,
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
  const r = pick(["pitch/assets/stickers/a.webp", "pitch/assets/stripe/x.webp"], names);
  assert.deepEqual(
    r.checks,
    names.filter((n) => r.checks.includes(n)),
  );
  assert.equal(new Set(r.checks).size, r.checks.length);
});

test("a part of the set never gets the whole set's pass name", () => {
  const part = pick(["pitch/assets/stripe/x.webp"], names);
  const other = pick(["pitch/assets/intro/film.mp4"], names);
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
  const r = pick(["pitch/assets/stripe/x.webp"], names);
  assert.match(
    say(r, names, 1),
    /^Running 3 of 40 checks for 1 changed file \(pitch\/assets\/stripe\/x\.webp: .*\)\. The whole set: run\.sh --all$/,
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
  for (const r of map.map) {
    assert.ok(r.why && r.checks.length, r.match);
    const picked = pick([r.match.replace("*", "x")], names, map);
    assert.equal(picked.mode, "some", `${r.match} must not need the whole set`);
  }
  for (const r of [...map.ignore, ...map.all]) assert.ok(r.why, r.match);
  assert.equal(
    readdirSync(join(root, "tools/pitch/checks")).length,
    names.length,
    "run.sh lists every check file",
  );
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

test("the changed files: against the newer of master and origin/master, so a stale local master doesn't add other PRs' files", () => {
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
    git("add", "-A");
    git("commit", "-qm", "base");
    // another PR merged on GitHub: origin/master moves on, the local master stays behind
    git("checkout", "-qb", "other");
    writeFileSync(join(repo, "pitch/a.js"), "2\n");
    git("commit", "-qam", "other PR");
    git("update-ref", "refs/remotes/origin/master", "HEAD");
    git("checkout", "-qb", "feat");
    writeFileSync(join(repo, "pitch/b.js"), "2\n");
    git("commit", "-qam", "this PR");
    assert.deepEqual(changedFiles(repo), ["pitch/b.js"], "only this PR's file, not the other PR's");
    // and the other way round: a local master ahead of a stale origin/master
    git("update-ref", "refs/heads/master", "refs/remotes/origin/master");
    git("update-ref", "refs/remotes/origin/master", "HEAD~2");
    assert.deepEqual(
      changedFiles(repo),
      ["pitch/b.js"],
      "local master newer: still only this PR's file",
    );
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("the paint parts run every check that shows the paint page, not the front's; the set-up, loader, rail and style run all", () => {
  for (const f of ["pitch/paint/20-intro.js", "pitch/paint/85-stripe.js"]) {
    const r = pick([f], names);
    assert.equal(r.mode, "some", f);
    for (const n of ["tour", "garage", "nogl", "startbytes", "tagsfull"])
      assert.ok(r.checks.includes(n), `${f} picks ${n}`);
    for (const n of ["front", "frontstill", "frontpace"])
      assert.ok(!r.checks.includes(n), `${f} leaves ${n} out (front.html has no paint script)`);
  }
  for (const f of [
    "pitch/paint/00-setup.js",
    "pitch/paint/00-loader.js",
    "pitch/paint/90-rail.js",
    "pitch/paint/style.css",
  ])
    assert.equal(pick([f], names).mode, "all", f);
});

test("a front-only change picks the front checks, not the walk", () => {
  const r = pick(["pitch/front.src.html"], names);
  assert.equal(r.mode, "some");
  for (const n of ["front", "frontstill", "frontpace", "nogithub", "nogl", "pageinfo"])
    assert.ok(r.checks.includes(n), n);
  for (const n of ["tour", "garage", "startbytes"]) assert.ok(!r.checks.includes(n), n);
  assert.deepEqual(pick(["public/projects/a.webp"], names).checks, [
    "front",
    "frontstill",
    "frontpace",
  ]);
  assert.ok(pick(["app/icon.svg/route.ts"], names).checks.includes("pageinfo"));
  assert.equal(
    pick(["app/page.tsx", "public/other.txt"], names).mode,
    "none",
    "the rest of app/ and public/",
  );
});

test("the stickers load with the start and the stripe's names are measured by plates", () => {
  const st = pick(["pitch/assets/stickers/a.webp"], names).checks;
  for (const n of ["startbytes", "startload", "startreveal"]) assert.ok(st.includes(n), n);
  assert.ok(pick(["pitch/assets/stripe/a.webp"], names).checks.includes("plates"));
});

test("the graphics-card slot picks the frame-speed checks", () => {
  const r = pick(["tools/passes/gpu-slot.sh"], names);
  assert.deepEqual(
    r.checks,
    names.filter((n) => FRAME.includes(n)),
  );
  assert.equal(pick(["tools/passes/passes.sh"], names).mode, "none");
});

// The class of miss a hand-written map makes: a check reads a hook (window.xTest, a dataset field) that some file defines.
// Whatever file holds a hook a check reads must either run everything or pick that check.
test("every file that holds a hook a check reads picks that check", () => {
  const sources = [
    ...readdirSync(join(root, "pitch/paint")).map((f) => `pitch/paint/${f}`),
    "pitch/paint.src.html",
    "pitch/front.src.html",
    "pitch/pace.js",
  ].filter((f) => !f.endsWith("order.txt"));
  const text = Object.fromEntries(sources.map((f) => [f, readFileSync(join(root, f), "utf8")]));
  const found = [];
  for (const n of names) {
    const code = readFileSync(join(root, `tools/pitch/checks/${n}.js`), "utf8");
    const hooks = new Set(
      code.match(/window\.[A-Za-z_]\w*|dataset\.[A-Za-z_]\w*|__bucketFall|bucketAt/g) ?? [],
    );
    for (const h of hooks)
      for (const f of sources) {
        const bare = h.replace(/^(window|dataset)\./, "");
        if (
          !text[f].includes(h) &&
          !(
            h.startsWith("window.") &&
            new RegExp(`\\b${bare}\\b`).test(text[f]) &&
            /Test$|^bucketAt$|^__bucketFall$|^sceneInventory$/.test(bare)
          )
        )
          continue;
        found.push([n, h, f]);
        const r = pick([f], names);
        assert.ok(
          r.mode === "all" || r.checks.includes(n),
          `${f} holds ${h}, which ${n} reads, but does not pick ${n}`,
        );
      }
  }
  assert.ok(found.length > 20, "the scan found the hooks (window.pickTest and the rest)");
});
