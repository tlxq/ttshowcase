// The sheet and the pair compare the branch with a base that builds three.js itself (from 81195a1). An older base is refused at once, with
// one sentence, instead of giving pictures from the wrong server and script rule. Run on a throwaway repo: no browser, no build.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const sheet = fileURLToPath(new URL("./sheet.sh", import.meta.url));
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));

function repoWith(files) {
  const dir = mkdtempSync(join(tmpdir(), "sheet-base-"));
  mkdirSync(join(dir, "tools/pitch"), { recursive: true });
  copyFileSync(sheet, join(dir, "tools/pitch/sheet.sh"));
  for (const f of files) writeFileSync(join(dir, f), "x\n");
  const run = (...a) => spawnSync("git", a, { cwd: dir, env, encoding: "utf8" });
  run("init", "-q");
  run("add", "-A");
  run("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "base");
  return dir;
}
const sheetOn = (dir) =>
  spawnSync("bash", ["tools/pitch/sheet.sh", "HEAD"], {
    cwd: dir,
    env,
    encoding: "utf8",
    timeout: 20000,
  });

test("a base from before three.js became the page's own file is refused with the oldest base that works", () => {
  const dir = repoWith(["tools/pitch/build.mjs"]);
  try {
    const r = sheetOn(dir);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /too old to compare with: the oldest base that works is 81195a1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a base that builds three.js itself passes the guard", () => {
  const dir = repoWith(["tools/pitch/build.mjs", "tools/pitch/three-bundle.mjs"]);
  try {
    const r = sheetOn(dir);
    assert.doesNotMatch(r.stderr, /too old/); // it stops later (no graphics script in the throwaway repo), not at the guard
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
