// The coverage guard for the pitch checks (Tom 11-30): a whole-set run measures what each check really touches, and fails when a
// check touched a file the map (tools/pitch/check-map.json) does not link it to. The map is then measured, not guessed.
//   - the browser side is in tools/pitch/wrap.mjs (--cover): V8 precise coverage of the page's script, counted from the page's load
//     event on (what runs while the page loads is every check's, so it is dropped), and every /assets/ file the page asked for;
//   - this file turns that into files: the paint script's function offsets become pitch/paint/*.js parts (the parts are joined in
//     one scope, tools/pitch/paint-parts.mjs, so a part is found by where its text starts in the built script), the asset paths become
//     pitch/assets/ files, and both are held against the map with pick.mjs ("all" counts as linked);
//   - style.css is not measured: its rules are one file whose change can reach any check that shows the page, so it stays "all".
//   node tools/pitch/coverage.mjs split <file>        stdin: one check's result line; writes its coverage to <file>, prints the line without it
//   node tools/pitch/coverage.mjs report <dir> [names] merges the <dir>/*.cov files, writes .cache/pitch/measured-map.json, runs the guard
//   node tools/pitch/coverage.mjs record             copies .cache/pitch/measured-map.json to tools/pitch/check-map.measured.json
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { loadMap, pick } from "./pick.mjs";

const root = resolve(import.meta.dirname, "../..");
export const MEASURED = join(root, ".cache/pitch/measured-map.json");
export const LAYOUT = join(root, ".cache/pitch/paint.layout.json");
export const RECORDED = join(import.meta.dirname, "check-map.measured.json");

// a job's name is "<check>-desktop" or "<check>-phone"; the map speaks of the check
export const checkOf = (job) => job.replace(/-(desktop|phone)$/, "");

// Where each part starts in the built page's script. Returns { length, parts: [{ name, start, end }] } or null when this
// <script> is not the paint script. A part is found by the first words of its text (up to a __PLACEHOLDER__ the build fills).
export function layout(script, parts) {
  const out = [];
  let at = 0;
  for (const { name, text } of parts) {
    const head = text
      .slice(0, 160)
      .split(/__[A-Z_]{3,}__/)[0]
      .trimEnd();
    if (head.length < 20)
      throw new Error(`pitch/paint/${name} starts with too little text to find in the build`);
    const i = script.indexOf(head, at);
    if (i < 0) return null;
    out.push({ name, start: i });
    at = i + head.length;
  }
  return {
    length: script.length,
    parts: out.map((p, k) => ({
      ...p,
      end: k + 1 < out.length ? out[k + 1].start : script.length,
    })),
  };
}

// the paint script's layout from the build: the build says where each part starts in the script it ships (.cache/pitch/paint.layout.json,
// tools/pitch/strip-comments.mjs), because the shipped script has no comments and the source text is no longer in it
export function layoutOfBuild(page, dir = "", file = LAYOUT) {
  const lay = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  if (lay) {
    for (const m of page.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g))
      if (m[1].length === lay.length) return lay;
    throw new Error(
      "The build's part layout doesn't fit the built page (run: mise run pitch:build)",
    );
  }
  throw new Error("Couldn't find the paint script's layout (run: mise run pitch:build)");
}

// the parts a set of function start offsets lies in (a function belongs to the part its text starts in)
export function partsTouched(lay, starts) {
  const hit = new Set();
  for (const s of starts)
    for (const p of lay.parts) if (s >= p.start && s < p.end) hit.add(`pitch/paint/${p.name}`);
  return hit;
}

// one check's coverage record: { scripts: { <script length>: [function start offsets] }, assets: ["/assets/x.webp"] }
export function touchedBy(cov, lay) {
  const files = new Set();
  const starts = cov.scripts?.[lay.length];
  if (starts) for (const f of partsTouched(lay, starts)) files.add(f);
  for (const a of cov.assets ?? [])
    if (a.startsWith("/assets/")) files.add(`pitch${a.split("?")[0]}`);
  return files;
}

// { checks: every check that sent coverage, files: { file: [checks] } } from { job: coverage record }
export function measure(covs, lay) {
  const map = {};
  for (const [job, cov] of Object.entries(covs))
    for (const f of touchedBy(cov, lay)) (map[f] ??= new Set()).add(checkOf(job));
  return {
    checks: [...new Set(Object.keys(covs).map(checkOf))].sort(),
    files: Object.fromEntries(
      Object.keys(map)
        .sort()
        .map((f) => [f, [...map[f]].sort()]),
    ),
  };
}

// the plain lines for every check that touched a file the map does not link it to.
// A picture most checks asked for is one the page fetches in the background on every load (the shared queue): the network
// cannot tell "fetched" from "used", so such a picture is left to the hand map. A paint part has no such exception.
export function guard(measured, names, map = loadMap()) {
  const lines = [];
  for (const [file, checks] of Object.entries(measured.files)) {
    if (file.startsWith("pitch/assets/") && checks.length * 2 > measured.checks.length) continue;
    for (const c of checks) {
      const r = pick([file], names, map);
      if (r.mode === "all" || r.checks.includes(c)) continue;
      lines.push(
        `The check ${c} used ${file}, but tools/pitch/check-map.json does not link them. Add ${c} to that file's entry.`,
      );
    }
  }
  return lines;
}

// the browser sends the result with a "cov" key; this takes it out. Returns { line, cov }.
export function splitResult(line) {
  try {
    const inner = JSON.parse(JSON.parse(line));
    const { cov, ...rest } = inner;
    return { line: JSON.stringify(JSON.stringify(rest)), cov: cov ?? null };
  } catch {
    return { line, cov: null };
  }
}

if (import.meta.main) {
  const [cmd, arg, namesArg] = process.argv.slice(2);
  if (cmd === "split") {
    const { line, cov } = splitResult(readFileSync(0, "utf8").trim());
    if (cov) writeFileSync(arg, JSON.stringify(cov));
    process.stdout.write(`${line}\n`);
  } else if (cmd === "report") {
    const names = (namesArg ?? "").split(" ").filter(Boolean);
    const covs = {};
    for (const f of readdirSync(arg).filter((n) => n.endsWith(".cov")))
      covs[f.slice(0, -4)] = JSON.parse(readFileSync(join(arg, f), "utf8"));
    const lay = layoutOfBuild(
      readFileSync(join(root, ".cache/pitch/paint.html"), "utf8"),
      join(root, "pitch/paint"),
    );
    const measured = measure(covs, lay);
    mkdirSync(join(root, ".cache/pitch"), { recursive: true });
    writeFileSync(MEASURED, `${JSON.stringify(measured, null, 1)}\n`);
    const missed =
      Object.keys(covs).length === 0
        ? ["No check sent its coverage, so the guard measured nothing."]
        : guard(measured, names);
    for (const l of missed) console.log(l);
    process.exit(missed.length ? 1 : 0);
  } else if (cmd === "record") {
    if (!existsSync(MEASURED)) {
      console.error("Nothing measured yet. Run: tools/pitch/run.sh --all");
      process.exit(1);
    }
    copyFileSync(MEASURED, RECORDED);
    console.log("Saved the measured map to tools/pitch/check-map.measured.json");
  } else {
    console.error("Usage: coverage.mjs split <file> | report <dir> <names> | record");
    process.exit(2);
  }
}
