// What ships of a pitch page has no source comments: they hold plan paths, review notes and machine names that are
// for the repo, not for a visitor. Inline <script> and <style> go through esbuild's whitespace pass (names and
// strings stay as written, so nothing about how the page runs changes), and <!-- --> comments go. A legal comment
// (/*! ... */ or @license: GSAP's) stays, as its licence asks.
import { transform, transformSync } from "esbuild";

import { PART_MARK } from "./paint-parts.mjs";

const JS = { loader: "js", minifyWhitespace: true, legalComments: "inline", target: "esnext" };

/** One script's text as it ships, for tools that look a source text up in the built page (tools/pitch/coverage.mjs). */
export const shippedJs = (code) => transformSync(code, JS).code.trim();

const BLOCK =
  /<!--[\s\S]*?-->|<style>([\s\S]*?)<\/style>|<script(?: type="module")?>([\s\S]*?)<\/script>/g;

// A script that carries part markers (paint-parts.mjs, readParts with markParts) loses them here, and `found` says where each
// part starts in the script as it ships: { length, parts: [{ name, start, end }] }, which tools/pitch/coverage.mjs reads.
function takeParts(code, found) {
  const marker = new RegExp(`${PART_MARK.replace(/[*/]/g, "\\$&")}(\\S+) \\*/\\n?`, "g");
  const parts = [];
  let out = "";
  let last = 0;
  for (const m of code.matchAll(marker)) {
    out += code.slice(last, m.index);
    parts.push({ name: m[1], start: out.length });
    last = m.index + m[0].length;
  }
  if (!parts.length) return code;
  out += code.slice(last);
  const text = out.trim();
  const lead = out.length - out.trimStart().length;
  found.length = text.length;
  found.parts = parts.map((p, k) => ({
    name: p.name,
    start: Math.max(0, p.start - lead),
    end: k + 1 < parts.length ? Math.max(0, parts[k + 1].start - lead) : text.length,
  }));
  return text;
}

/** The page's text with comments out. Async: esbuild's transform is. `found` (optional) is filled as takeParts says. */
export async function stripComments(html, found = {}) {
  const parts = [];
  let last = 0;
  for (const m of html.matchAll(BLOCK)) {
    parts.push(html.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[0].startsWith("<!--")) continue;
    const css = m[1] !== undefined;
    const body = css ? m[1] : m[2];
    const { code } = await transform(body, css ? { ...JS, loader: "css" } : JS);
    const text = css ? code.trim() : takeParts(code, found);
    parts.push(m[0].replace(body, () => text));
  }
  parts.push(html.slice(last));
  return parts.join("");
}
