import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DESCRIPTION,
  FRONT_TITLE,
  KNOWS_ABOUT,
  PERSON_DESCRIPTION,
  NOINDEX,
  PRIVATE_PATHS,
  PUBLIC_PAGES,
  SITE,
  SHARE_ALT,
  SHARE_IMAGE,
  WALK_DESCRIPTION,
  WALK_PATH,
  WALK_TITLE,
  pageTitle,
  personJsonLd,
  personJsonLdText,
  themeColor,
  tokenColour,
} from "./head.ts";
import { inlineHashes } from "../../tools/csp/manifest.mjs";
import { ico, SIZES, sourceHash, SOURCE_HASH_FILE } from "../../tools/icons/favicon.mjs";

const read = (path: string) => readFileSync(path, "utf8");

test("the description is Tom's text, and it is written in one place", () => {
  assert.equal(
    DESCRIPTION,
    "Tom Larsson, product engineer from Sweden. I build and run web and mobile products myself, from sketch to live, with AI in the work every day.",
  );
  assert.equal(FRONT_TITLE, "Tom Larsson, product engineer");
  assert.equal(WALK_TITLE, "The walk · Tom Larsson");
  // the front (/) and the walk (/showcase) are the pitch pages; their heads carry these words, each once, never another text
  const meta = (html: string, tag: string) =>
    [...html.matchAll(new RegExp(`<meta ${tag} content="([^"]*)">`, "g"))].map((m) => m[1]);
  const front = read("pitch/front.src.html");
  assert.match(front, new RegExp(`<title>${FRONT_TITLE}</title>`));
  for (const tag of [
    'name="description"',
    'property="og:description"',
    'name="twitter:description"',
  ])
    assert.deepEqual(meta(front, tag), [DESCRIPTION], `front ${tag}`);
  for (const tag of ['property="og:title"', 'name="twitter:title"'])
    assert.deepEqual(meta(front, tag), [FRONT_TITLE], `front ${tag}`);
  const walk = read("pitch/paint.src.html");
  assert.match(walk, new RegExp(`<title>${WALK_TITLE}</title>`));
  for (const tag of [
    'name="description"',
    'property="og:description"',
    'name="twitter:description"',
  ])
    assert.deepEqual(meta(walk, tag), [WALK_DESCRIPTION], `walk ${tag}`);
  for (const tag of ['property="og:title"', 'name="twitter:title"'])
    assert.deepEqual(meta(walk, tag), [WALK_TITLE], `walk ${tag}`);
  assert.ok(WALK_DESCRIPTION.length >= 100, "LinkedIn wants 100 characters or more");
});

test("each public page names its own address, and none says noindex (go-live, Tom 12-01)", () => {
  for (const [file, address] of [
    ["pitch/front.src.html", SITE + "/"],
    ["pitch/paint.src.html", SITE + WALK_PATH],
  ] as const) {
    const html = read(file);
    assert.deepEqual(
      [...html.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]),
      [address],
      file,
    );
    assert.deepEqual(
      [...html.matchAll(/<meta property="og:url" content="([^"]*)">/g)].map((m) => m[1]),
      [address],
      file,
    );
    assert.doesNotMatch(html, /<meta name="robots"/, file);
    for (const tag of [
      'name="twitter:card" content="summary_large_image"',
      `name="twitter:image" content="${SHARE_IMAGE}"`,
      `property="og:image" content="${SHARE_IMAGE}"`,
    ])
      assert.ok(html.includes(`<meta ${tag}>`), `${file}: ${tag}`);
    assert.ok(html.includes(`content="${SHARE_ALT}"`), file);
  }
});

test("the JSON-LD block is valid JSON with exactly the approved fields", () => {
  const block = JSON.parse(personJsonLdText());
  assert.deepEqual(block, {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Tom Larsson",
    jobTitle: "Product engineer",
    description: PERSON_DESCRIPTION,
    knowsAbout: [...KNOWS_ABOUT],
    url: "https://ttdevs.com",
    image: SHARE_IMAGE,
    address: { "@type": "PostalAddress", addressCountry: "SE" },
    sameAs: ["https://github.com/tlxq", "https://linkedin.com/in/tlxq"],
  });
  assert.equal(SHARE_IMAGE, "https://ttdevs.com/share.jpg");
  assert.deepEqual(Object.keys(block).sort(), [
    "@context",
    "@type",
    "address",
    "description",
    "image",
    "jobTitle",
    "knowsAbout",
    "name",
    "sameAs",
    "url",
  ]);
  const hosts = block.sameAs.map((u: string) => new URL(u).hostname).sort();
  assert.deepEqual(hosts, ["github.com", "linkedin.com"]);
  assert.doesNotMatch(personJsonLdText(), /mailto|email|[\w.]+@[\w.]+/i);
  assert.doesNotMatch(personJsonLdText(), /</); // can never close its own tag
});

test("the Person's description and knowsAbout say only what the front page says", () => {
  // schema.org Person: description is Text, knowsAbout is Text, Thing or URL (a list of names here)
  assert.equal(typeof personJsonLd().description, "string");
  assert.ok(
    DESCRIPTION.toLowerCase().includes(PERSON_DESCRIPTION.replace(/\.$/, "").toLowerCase()),
  );
  assert.ok(PERSON_DESCRIPTION.length <= 160);
  assert.equal(new Set(KNOWS_ABOUT).size, KNOWS_ABOUT.length);
  const front = read("pitch/front.src.html").replace(
    /<script type="application\/ld\+json">.*?<\/script>/s,
    "",
  );
  for (const name of KNOWS_ABOUT) assert.ok(front.includes(name), `the front never says ${name}`);
});

test("the walk says its three builds and the way to the front with no script (noscript)", () => {
  const walk = read("pitch/paint.src.html");
  const block = /<noscript>(.*?)<\/noscript>/s.exec(walk)?.[1] ?? "";
  assert.equal((walk.match(/<noscript>/g) ?? []).length, 1);
  assert.deepEqual(
    [...block.matchAll(/<li><b>([^<]*)<\/b>/g)].map((m) => m[1]),
    ["epaRadar", "Rädda Vårfruberga", "edgeflow.se"],
  );
  const hrefs = [...block.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(hrefs.includes("/"), "a link to the front");
  // every address and every line is one the front page already carries
  const front = read("pitch/front.src.html");
  for (const href of hrefs.filter((h) => h !== "/"))
    assert.ok(front.includes(`href="${href}"`), String(href));
  for (const line of block.matchAll(/<\/b>: ([^<]*?)(?: <a|<\/li>)/g)) {
    assert.ok(front.replace(/<[^>]*>/g, "").includes(line[1]!.trim()), line[1]!);
  }
  assert.doesNotMatch(block, /style=|<script|<img/); // plain words and links: the CSP needs nothing for it
});

test("the block is data for the CSP: it needs no hash, and the front page carries it once", () => {
  const html = `<script type="application/ld+json">${personJsonLdText()}</script>`;
  assert.deepEqual(inlineHashes(html), []);
  const front = read("pitch/front.src.html");
  assert.equal((front.match(/application\/ld\+json/g) ?? []).length, 1);
  // the front's block is the approved one, field for field (src/head/head.ts)
  const inPage = /<script type="application\/ld\+json">([^<]*)<\/script>/.exec(front)?.[1] ?? "";
  assert.deepEqual(JSON.parse(inPage), JSON.parse(personJsonLdText()));
  assert.equal((read("pitch/paint.src.html").match(/ld\+json/g) ?? []).length, 0);
  assert.doesNotMatch(read("app/layout.tsx"), /ld\+json/);
});

test("the person's profile links come from the site's own content", () => {
  assert.deepEqual(
    personJsonLd().sameAs,
    ["github.com/tlxq", "linkedin.com/in/tlxq"].map((p) => "https://" + p),
  );
  assert.match(read("src/content/look.ts"), /"https:\/\/linkedin\.com\/in\/tlxq"/);
});

test("every other page is 'Page · Tom Larsson'", () => {
  assert.equal(pageTitle("Privacy"), "Privacy · Tom Larsson");
  for (const [file, name] of [
    ["app/privacy/page.tsx", "Privacy"],
    ["app/admin/page.tsx", "Sign in"],
    ["app/not-found.tsx", "Page not found"],
  ] as const) {
    assert.match(read(file), new RegExp(`title: pageTitle\\("${name}"\\)`), file);
  }
});

test("private pages say noindex, and no private path is in the sitemap list", () => {
  assert.deepEqual(NOINDEX, { index: false, follow: false });
  for (const file of ["app/admin/page.tsx"]) {
    assert.match(read(file), /robots: NOINDEX/, file);
  }
  const headers: { source: string; headers: { key: string; value: string }[] }[] = JSON.parse(
    read("vercel.json"),
  ).headers;
  for (const source of ["/admin"]) {
    const rule = headers.find((h) => h.source === source);
    assert.match(
      rule?.headers.find((h) => h.key === "X-Robots-Tag")?.value ?? "",
      /noindex/,
      source,
    );
  }
  assert.deepEqual([...PUBLIC_PAGES], ["/", "/showcase", "/privacy"]);
  for (const page of PUBLIC_PAGES as readonly string[]) {
    assert.ok(!PRIVATE_PATHS.some((p) => page === p || page.startsWith(p + "/")), page);
  }
  assert.match(
    read("app/sitemap.ts"),
    /PUBLIC_PAGES\.map\(\(path\) => \(\{ url: SITE \+ path \}\)\)/,
  );
});

test("the bar's colour is the page's ground, read from tokens.css", () => {
  assert.equal(tokenColour(":root { --a: #123abc; }", "--a"), "#123abc");
  assert.throws(() => tokenColour(":root {}", "--a"));
  // the whole name only: a longer token never answers for a shorter one
  assert.throws(() =>
    tokenColour(":root { --look-ground-x: #111; --x--look-ground: #222; }", "--look-ground"),
  );
  assert.equal(
    tokenColour(":root { --look-ground-x: #111; --look-ground: #222; }", "--look-ground"),
    "#222",
  );
  assert.equal(themeColor(), tokenColour(read("src/design/tokens.css"), "--look-ground"));
  assert.match(read("app/layout.tsx"), /themeColor: themeColor\(\)/);
});

test("favicon.ico holds the 16, 32 and 48 px pictures, linked and cached", () => {
  assert.deepEqual(SIZES, [16, 32, 48]);
  const file = readFileSync("public/favicon.ico");
  assert.deepEqual([...file.subarray(0, 6)], [0, 0, 1, 0, 3, 0]);
  const sizes = [0, 1, 2].map((i) => file[6 + 16 * i]);
  assert.deepEqual(sizes, [16, 32, 48]);
  for (let i = 0; i < 3; i++) {
    const at = file.readUInt32LE(6 + 16 * i + 12);
    assert.equal(file.subarray(at + 1, at + 4).toString(), "PNG");
  }
  // the packer round-trips: a made file has the same layout
  const png = Buffer.from("\x89PNG-test");
  assert.equal(ico(SIZES.map((size) => ({ size, png }))).readUInt16LE(4), 3);
  assert.match(read("app/layout.tsx"), /url: "\/favicon\.ico"/);
  const rule = JSON.parse(read("vercel.json")).headers.find(
    (h: { source: string }) => h.source === "/favicon.ico",
  );
  assert.match(JSON.stringify(rule), /max-age=604800/);
  assert.match(read(SOURCE_HASH_FILE), /^[0-9a-f]{64}\n$/);
  assert.notEqual(sourceHash("<svg/>"), sourceHash("<svg />"));
});
