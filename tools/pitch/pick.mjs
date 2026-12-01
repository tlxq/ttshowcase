// Which pitch checks a change can affect (tools/pitch/check-map.json). run.sh asks this before it walks anything.
//   node tools/pitch/pick.mjs <check name>...   reads the changed files from git (against master's merge-base, plus
//   uncommitted and new files) and prints four lines: the mode (all, some or none), the picked checks, one sentence,
//   and the name a pass is saved under.
// PITCH_BASE=<ref> compares against that ref instead of master (to try the picker on a branch that already holds the change).
// A file the map does not know, or one that is shared, picks every check. Nothing changed that the pitch uses: none.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const here = import.meta.dirname;
export const loadMap = () => JSON.parse(readFileSync(join(here, "check-map.json"), "utf8"));

// "dir/" = everything under it; "*" = any run of characters except "/"; anything else = that exact file
export function matches(pattern, file) {
  if (pattern.endsWith("/")) return file.startsWith(pattern);
  if (!pattern.includes("*")) return file === pattern;
  const re = pattern
    .split("*")
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^/]*");
  return new RegExp(`^${re}$`).test(file);
}

function expand(list, groups, names) {
  const out = [];
  for (const c of list) {
    const items = c.startsWith("@") ? groups[c.slice(1)] : [c];
    if (!items) throw new Error(`check-map.json: no group ${c}`);
    for (const n of items) {
      if (!names.includes(n)) throw new Error(`check-map.json: ${n} is not a check in run.sh`);
      out.push(n);
    }
  }
  return out;
}

// files: the changed files; names: every check name (run.sh); returns { mode, checks, why }
export function pick(files, names, map = loadMap()) {
  const picked = new Set();
  const reasons = [];
  let wholeWhy = null;
  let relevant = 0;
  for (const file of files) {
    const own = /^tools\/pitch\/checks\/([a-z0-9-]+)\.js$/.exec(file)?.[1];
    if (own && names.includes(own)) {
      relevant++;
      picked.add(own);
      reasons.push(`${file}: its own check`);
      continue;
    }
    const shared = map.all.find((r) => matches(r.match, file));
    const rule = shared ? null : map.map.find((r) => matches(r.match, file));
    if (!shared && !rule && map.ignore.some((r) => matches(r.match, file))) continue; // a mapped file wins over an ignored folder
    relevant++;
    if (!rule) {
      wholeWhy ??= `${file} ${shared ? `is shared: ${shared.why}` : "is not in the map"}`;
      continue;
    }
    for (const n of expand(rule.checks, map.groups, names)) picked.add(n);
    reasons.push(`${file}: ${rule.why}`);
  }
  if (wholeWhy) return { mode: "all", checks: names, why: wholeWhy };
  if (!relevant) return { mode: "none", checks: [], why: "" };
  const checks = names.filter((n) => picked.has(n));
  if (checks.length === names.length)
    return { mode: "all", checks: names, why: reasons.join("; ") };
  return { mode: "some", checks, why: reasons.join("; ") };
}

// the saved-pass name: a whole set is "pitch"; a part has its own name, so it can never stand for the whole set
export const passName = (r) =>
  r.mode === "all"
    ? "pitch"
    : `pitch-part-${createHash("sha256").update(r.checks.join(" ")).digest("hex").slice(0, 10)}`;

export function say(r, names, nFiles) {
  const files = `${nFiles} changed file${nFiles === 1 ? "" : "s"}`;
  if (r.mode === "none")
    return `Nothing to run: ${files}, none used by the pitch. The whole set: run.sh --all`;
  if (r.mode === "all") return `Running all ${names.length} checks: ${r.why}.`;
  const shown = r.why.length > 160 ? `${r.why.slice(0, 157)}...` : r.why;
  return `Running ${r.checks.length} of ${names.length} checks for ${files} (${shown}). The whole set: run.sh --all`;
}

export function changedFiles(cwd) {
  const git = (...a) => spawnSync("git", a, { cwd, encoding: "utf8" });
  // the newest merge-base wins: the local master is often behind origin/master (work happens in worktrees and the
  // main checkout is seldom pulled), and an old base counts other merged PRs' files as this branch's
  let base = "";
  for (const ref of process.env.PITCH_BASE
    ? [process.env.PITCH_BASE]
    : ["master", "origin/master"]) {
    const r = git("merge-base", "HEAD", ref);
    if (r.status !== 0) continue;
    const mb = r.stdout.trim();
    if (!base || git("merge-base", "--is-ancestor", base, mb).status === 0) base = mb;
  }
  if (!base) return null;
  const diff = git("diff", "--name-only", "--no-renames", base);
  const fresh = git("ls-files", "--others", "--exclude-standard");
  if (diff.status !== 0 || fresh.status !== 0) return null;
  return [...new Set([...diff.stdout.split("\n"), ...fresh.stdout.split("\n")].filter(Boolean))];
}

if (import.meta.main) {
  const names = process.argv.slice(2);
  const files = changedFiles(join(here, "../.."));
  const r = files
    ? pick(files, names)
    : { mode: "all", checks: names, why: "no merge-base with master was found" };
  console.log(r.mode);
  console.log(r.checks.join(" "));
  console.log(say(r, names, files ? files.length : 0));
  console.log(passName(r));
}
