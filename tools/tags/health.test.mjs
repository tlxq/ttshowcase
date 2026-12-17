// tools/tags/health.sh: its exit codes, with a fake psql and curl on PATH (nothing live is read) and a home folder
// of its own with a made-up database address and Vercel login. The address must never show in the output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dirname, "health.sh");
const secret = "postgres://user:hunter2@db.example/neondb";
const fine = [
  "tags|up|street|2",
  "blocks|1|0",
  "sends|0",
  "size|8388608",
  "conn|ttshowcase_site|1",
].join("\n");
const project = {
  id: "prj_1",
  deploymentExpiration: {
    expirationDays: 7,
    expirationDaysProduction: 14,
    expirationDaysCanceled: 7,
    expirationDaysErrored: 7,
    deploymentsToKeep: 10,
  },
};
const deployments = {
  deployments: [
    { target: "production", created: Date.now() },
    { target: null, created: Date.now() - 86400000 },
  ],
  pagination: { next: null },
};

// mise's shims read their settings from the home folder, so with a made-up one they refuse to start: the real tools only
const realPath = process.env.PATH.split(":").filter((dir) => !dir.includes("/mise/shims"));

function run({ rows = fine, proj = project, psqlFails = false } = {}) {
  const home = mkdtempSync(join(tmpdir(), "tags-health-"));
  try {
    mkdirSync(join(home, "bin"));
    mkdirSync(join(home, ".config/ttdevs"), { recursive: true });
    writeFileSync(join(home, ".config/ttdevs/ttshowcase-tags-db.url"), `${secret}\n`);
    writeFileSync(join(home, "auth.json"), JSON.stringify({ token: "vercel-secret-token" }));
    writeFileSync(join(home, "rows.txt"), rows + "\n");
    writeFileSync(join(home, "project.json"), JSON.stringify(proj));
    writeFileSync(join(home, "deployments.json"), JSON.stringify(deployments));
    const fake = (name, body) => {
      writeFileSync(join(home, "bin", name), `#!/bin/bash\n${body}\n`);
      chmodSync(join(home, "bin", name), 0o755);
    };
    fake(
      "psql",
      psqlFails
        ? `cat >/dev/null; echo "could not connect to ${secret}"; exit 2`
        : `cat >/dev/null; cat "${home}/rows.txt"`,
    );
    fake(
      "curl",
      `cat >/dev/null\nfor a in "$@"; do u="$a"; done\ncase "$u" in */v9/projects/*) cat "${home}/project.json";; *) cat "${home}/deployments.json";; esac`,
    );
    return spawnSync("bash", [script], {
      env: {
        PATH: [join(home, "bin"), ...realPath].join(":"),
        HOME: home,
        VERCEL_AUTH_FILE: join(home, "auth.json"),
      },
      encoding: "utf8",
    });
  } finally {
    rmSync(home, { recursive: true });
  }
}

test("tags:health passes when all is fine", () => {
  const r = run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /All fine\./);
  assert.match(r.stdout, /Deployments: 1 preview, 1 production/);
});

test("tags:health puts a tag waiting over 7 days first and exits 1", () => {
  const r = run({ rows: `${fine}\nwaiting|abc-123|2026-11-01|5` });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^NEEDS TOM {2}Waiting over 7 days: abc-123, 2026-11-01, name 5 letters/);
});

test("tags:health flags leftover sends rows", () => {
  const r = run({ rows: fine.replace("sends|0", "sends|4") });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /NEEDS TOM {2}4 sends rows older than 30 days/);
});

test("tags:health flags a table the site role lacks a grant on", () => {
  const r = run({ rows: `${fine}\ngrant|tags|DELETE,UPDATE` });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Missing grant: ttshowcase_site can't delete\/update on tags/);
});

test("tags:health flags a changed storage policy", () => {
  const changed = structuredClone(project);
  changed.deploymentExpiration.expirationDays = 30;
  const r = run({ proj: changed });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /storage policy changed: now 30\/14\/7\/7\/10, was 7\/14\/7\/7\/10/);
});

test("tags:health never prints the database address or the token, even when the database fails", () => {
  for (const r of [run(), run({ psqlFails: true })]) {
    assert.doesNotMatch(r.stdout + r.stderr, /hunter2|vercel-secret-token/);
  }
  const bad = run({ psqlFails: true });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Couldn't read the tag store/);
});
