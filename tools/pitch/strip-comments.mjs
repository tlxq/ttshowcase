// What ships of a pitch page has no source comments: they hold plan paths, review notes and machine names that are
// for the repo, not for a visitor. Inline <script> and <style> go through esbuild's whitespace pass (names and
// strings stay as written, so nothing about how the page runs changes), and <!-- --> comments go. A legal comment
// (/*! ... */ or @license: GSAP's) stays, as its licence asks.
import { transform } from "esbuild";

const BLOCK =
  /<!--[\s\S]*?-->|<style>([\s\S]*?)<\/style>|<script(?: type="module")?>([\s\S]*?)<\/script>/g;

/** The page's text with comments out. Async: esbuild's transform is. */
export async function stripComments(html) {
  const parts = [];
  let last = 0;
  for (const m of html.matchAll(BLOCK)) {
    parts.push(html.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[0].startsWith("<!--")) continue;
    const css = m[1] !== undefined;
    const body = css ? m[1] : m[2];
    const { code } = await transform(body, {
      loader: css ? "css" : "js",
      minifyWhitespace: true,
      legalComments: "inline",
      target: "esnext",
    });
    parts.push(m[0].replace(body, () => code.trim()));
  }
  parts.push(html.slice(last));
  return parts.join("");
}
