// Whole walks and pitch checks queue in the desk's test lane (~/.1dot testlane, workflow-audit step 4, 11-26) from
// before the saved-pass lookup, so the build and the check hold the slot together. Runs build-first.sh in a throwaway
// copy with testlane and passes.sh stubbed.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "lane-"));
  const repo = join(dir, "repo");
  const bin = join(dir, "bin");
  mkdirSync(join(repo, "tools", "passes"), { recursive: true });
  mkdirSync(bin);
  copyFileSync(
    join(import.meta.dirname, "build-first.sh"),
    join(repo, "tools", "passes", "build-first.sh"),
  );
  const stub = (path, body) => {
    writeFileSync(path, `#!/bin/sh\n${body}\n`);
    chmodSync(path, 0o755);
  };
  stub(join(bin, "testlane"), `printf '%s|' "$@" > "${dir}/lane.log"`); // notes how it was called
  stub(join(repo, "tools", "passes", "passes.sh"), `echo "$@" >> "${dir}/passes.log"; exit 1`); // never skips
  stub(join(bin, "mise"), `echo "mise $*" >> "${dir}/mise.log"`);
  stub(
    join(repo, "check.sh"),
    `if [ "$1" = --plan ]; then echo "plan $* all=$PITCH_ALL" >> "${dir}/passes.log"; exit \${PLAN_RC:-1}; fi\necho "check $* all=$PITCH_ALL" >> "${dir}/passes.log"`,
  );
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  delete env.TESTLANE_HELD;
  const run = (args, extra = {}, pass = "walk") =>
    spawnSync(
      "bash",
      [join(repo, "tools", "passes", "build-first.sh"), pass, "build", "./check.sh", ...args],
      {
        env: { ...env, ...extra },
        encoding: "utf8",
      },
    );
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : "");
  return { dir, repo, run, read };
}

test("a whole run hands itself to testlane before the pass lookup", () => {
  const t = setup();
  try {
    t.run(["--force"]);
    assert.equal(
      t.read("lane.log"),
      `run|--name|ttshowcase walk|--|${t.repo}/tools/passes/build-first.sh|walk|build|./check.sh|--force|`,
    );
    assert.equal(t.read("passes.log"), "");
  } finally {
    rmSync(t.dir, { recursive: true, force: true });
  }
});

test("inside a held slot it looks up the pass, builds and runs, without asking testlane again", () => {
  const t = setup();
  try {
    const r = t.run([], { TESTLANE_HELD: "1" });
    assert.equal(r.status, 0);
    assert.equal(t.read("lane.log"), "");
    assert.equal(t.read("passes.log"), "skip walk\ncheck  all=\n");
  } finally {
    rmSync(t.dir, { recursive: true, force: true });
  }
});

test("a named single check doesn't queue (the quick loop)", () => {
  const t = setup();
  try {
    t.run(["contrast-phone"]);
    assert.equal(t.read("lane.log"), "");
    assert.equal(t.read("passes.log"), "check contrast-phone all=\n");
  } finally {
    rmSync(t.dir, { recursive: true, force: true });
  }
});

// 11-30: the pitch asks its own runner (--plan) before it builds: a change with nothing for the pitch, or a part that
// already passed, builds nothing; otherwise it builds and the runner gets the same arguments and PITCH_ALL (the night run).
test("the pitch builds nothing when its plan says nothing needs to run", () => {
  const t = setup();
  try {
    const r = t.run([], { TESTLANE_HELD: "1", PLAN_RC: "0" }, "pitch");
    assert.equal(r.status, 0);
    assert.equal(t.read("passes.log"), "plan --plan all=\n");
    assert.equal(t.read("mise.log"), "", "no build");
  } finally {
    rmSync(t.dir, { recursive: true, force: true });
  }
});

test("the pitch builds and runs when its plan says to, and PITCH_ALL and --all reach the runner", () => {
  const t = setup();
  try {
    t.run(["--all"], { TESTLANE_HELD: "1", PLAN_RC: "1", PITCH_ALL: "1" }, "pitch");
    assert.equal(t.read("passes.log"), "plan --plan --all all=1\ncheck --all all=1\n");
    assert.equal(t.read("mise.log"), "mise run build\n");
  } finally {
    rmSync(t.dir, { recursive: true, force: true });
  }
});

test("a named pitch check skips the plan and the lane", () => {
  const t = setup();
  try {
    t.run(["contrast-phone"], {}, "pitch");
    assert.equal(t.read("passes.log"), "check contrast-phone all=\n");
    assert.equal(t.read("lane.log"), "");
  } finally {
    rmSync(t.dir, { recursive: true, force: true });
  }
});
