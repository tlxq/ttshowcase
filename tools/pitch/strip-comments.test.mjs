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

test("part markers come out of the script and say where each part starts in what ships", async () => {
  const html =
    "<script>/*! @@part a.js */\n(() => {\n  var a = 1; // one\n/*! @@part b.js */\n  var b = 2;\n})();\n</script>";
  const found = {};
  const out = await stripComments(html, found);
  assert.ok(!out.includes("@@part"), "a marker shipped");
  const script = out.slice("<script>".length, -"</script>".length);
  assert.equal(found.length, script.length);
  assert.deepEqual(
    found.parts.map((p) => p.name),
    ["a.js", "b.js"],
  );
  assert.ok(script.slice(found.parts[1].start).startsWith("var b"), "b starts at its code");
  assert.equal(found.parts[0].end, found.parts[1].start);
});
