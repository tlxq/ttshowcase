// tools/pitch/strip-comments.mjs: what ships has no source comments, keeps legal ones, and keeps the page's strings.
import assert from "node:assert/strict";
import { test } from "node:test";

import { stripComments } from "./strip-comments.mjs";

test("comments in html, style and script are gone; legal comments, strings and ld+json stay", async () => {
  const html = [
    "<!doctype html>",
    "<!-- the Direction page is in ~/.claude/plans/x.md -->",
    '<script type="application/ld+json">{"a":"// not a comment"}</script>',
    '<style>/* S23 only */ .a { color: red; } /*! keep (MIT) */ .b { background: url("assets/x.webp"); }</style>',
    "<script>/*! GSAP licence */ var a = 1; // the desk\n/* tlxq" +
      "Desk */ var s = 'a // b' + 'x'; console.log(a, s);</script>",
    '<script type="module">// /home/tom\nimport * as T from "./three.js"; console.log(T);</script>',
  ].join("\n");
  const out = await stripComments(html);
  for (const word of ["Direction", "claude", "plans", "S23", "desk", "tlxq" + "Desk", "/home"])
    assert.ok(!out.includes(word), `${word} shipped`);
  assert.ok(out.includes("GSAP licence") && out.includes("keep (MIT)"), "legal comment lost");
  assert.ok(out.includes('{"a":"// not a comment"}'), "ld+json changed");
  assert.ok(out.includes("a // b"), "a string was cut");
  assert.match(out, /url\(.?assets\/x\.webp.?\)/, "css url lost");
  assert.ok(out.includes('"./three.js"'), "module import changed");
});
