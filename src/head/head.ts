import { readFileSync } from "node:fs";
import { lookAsk } from "../content/look.ts";

/** Everything the pages say about themselves to search, shared links and the browser bar, in one place. */
export const SITE = "https://ttdevs.com";
export const NAME = "Tom Larsson";

/** The front page's title, as it has always been. */
export const FRONT_TITLE = "Tom Larsson, product engineer";

/** What a shared link and a search result say under the title: meta, og and twitter all take it from here
 * (Tom's words 11-27; LinkedIn wants 100 characters or more). */
export const DESCRIPTION =
  "Tom Larsson, product engineer from Sweden. I build and run web and mobile products myself, from sketch to live, with AI in the work every day.";

/** Every other page: "Page · Tom Larsson". */
export const pageTitle = (page: string) => `${page} · ${NAME}`;

/** The walk's address (Tom 12-01): the front is /, the walk along the wall is /showcase. */
export const WALK_PATH = "/showcase";

/** The walk's own title and description for search and shared links (pitch/paint.src.html carries the same words; a test
 * holds them equal). The share picture is the front's. */
export const WALK_TITLE = pageTitle("The walk");
export const WALK_DESCRIPTION =
  "A walk along a wall at night, through Tom Larsson's work and the tags visitors left. Leave your own on the way.";

/** Pages meant for search, with the address each one is listed under (sitemap.xml). */
export const PUBLIC_PAGES = ["/", WALK_PATH, "/privacy"] as const;

/** Pages and files search must never list: Tom's sign-in. Its own robots tag says it, and vercel.json sends the same as a
 * header. The old addresses (/look, /wall, /next, /next/front) only redirect (vercel.json). */
export const PRIVATE_PATHS = ["/admin"] as const;

/** The robots tag of a private page. */
export const NOINDEX = { index: false, follow: false } as const;

/** The share picture's address, as search and chats must read it. */
export const SHARE_IMAGE = `${SITE}/share.jpg`;

/** What the share picture shows, for og:image:alt and twitter:image:alt (picture and text approved by Tom 11-27). The new
 * front's pages (pitch/*.src.html) carry the same words; src/head/icons.test.ts holds them equal. */
export const SHARE_ALT =
  "Tom Larsson, product engineer: a black and white portrait in front of a concrete wall with blue paint poured down it, signed with his tlxq tag.";

/** The Person's one line: the front's description without the name, which the block already gives. */
export const PERSON_DESCRIPTION =
  "Product engineer from Sweden. I build and run web and mobile products myself, from sketch to live.";

/** What he works with, only the names the front page itself shows (the role line and each build's stack). */
export const KNOWS_ABOUT = [
  "TypeScript",
  "React",
  "C#",
  ".NET",
  "Postgres",
  "React Native",
  "Expo",
  "Next.js",
  "Supabase",
  "Astro",
] as const;

const link = (host: string) => lookAsk.links.find((l) => new URL(l.href).hostname === host)?.href;

/** The Person block for the front page: the profile links are the site's own (src/content/look.ts), no e-mail. */
export function personJsonLd() {
  const sameAs = [link("github.com"), link("linkedin.com")].filter((u): u is string => !!u);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: NAME,
    jobTitle: "Product engineer",
    description: PERSON_DESCRIPTION,
    knowsAbout: [...KNOWS_ABOUT],
    url: SITE,
    image: SHARE_IMAGE,
    address: { "@type": "PostalAddress", addressCountry: "SE" },
    sameAs,
  };
}

/** The block as the text inside its script tag. "<" is escaped so no value can ever close the tag early. */
export function personJsonLdText() {
  return JSON.stringify(personJsonLd()).replace(/</g, "\\u003c");
}

/** A colour from the one token file. */
export function tokenColour(css: string, name: string): string {
  // the whole name: nothing name-like before it, the colon right after it
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?<![\\w-])${escaped}\\s*:\\s*(#[0-9a-fA-F]{3,8})`).exec(css);
  if (!m) throw new Error(`head: no colour token ${name} in tokens.css`);
  return m[1]!;
}

/** The browser bar's colour. The live page has no day and night switch (it is one dark page; the day blue exists only in
 * the walk), so there is one value: the page's own ground, so the bar and the page are one black. */
export function themeColor(): string {
  return tokenColour(readFileSync("src/design/tokens.css", "utf8"), "--look-ground");
}
