// The paint pitch's three.js (r187, from node_modules/three, the same copy the site's own code uses): ONE file, bundled and minified by esbuild
// with only what pitch/paint/*.js asks for as THREE.<Name>, so the page's `THREE.Name` stays as it was and nothing else is shipped.
// The page imports it as an ES module from its own origin ('self' in the script rule; no outside address).
// A name the page uses that is in neither three.js nor ADDONS fails the build with that name.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

// what is not in three's main file: the addons (three/examples/jsm), by the name the page uses
export const ADDONS = {
  EffectComposer: "postprocessing/EffectComposer.js",
  RenderPass: "postprocessing/RenderPass.js",
  ShaderPass: "postprocessing/ShaderPass.js",
  UnrealBloomPass: "postprocessing/UnrealBloomPass.js",
};

// ours: what keeps the r147 look (pitch/three-legacy.js), by the name the page uses
export const EXTRAS = {
  legacyLights: "pitch/three-legacy.js",
  legacyBloom: "pitch/three-legacy.js",
  legacyToneMapping: "pitch/three-legacy.js",
};

/** The THREE.<Name>s the paint parts use, sorted. */
export function namesUsed(dir) {
  const names = new Set();
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".js")))
    for (const m of readFileSync(join(dir, f), "utf8").matchAll(/\bTHREE\.([A-Za-z_]\w*)/g))
      names.add(m[1]);
  return [...names].sort();
}

/** The entry file's text: one export line per name. */
export function entry(names, known, root = "") {
  const unknown = names.filter((n) => !(n in ADDONS) && !(n in EXTRAS) && !known.has(n));
  if (unknown.length)
    throw new Error(
      `pitch/paint uses THREE.${unknown.join(", THREE.")}, which three r187 has no export of. Rename it, or add an addon to ADDONS in tools/pitch/three-bundle.mjs`,
    );
  return names
    .map((n) =>
      n in ADDONS
        ? `export { ${n} } from "three/examples/jsm/${ADDONS[n]}";`
        : n in EXTRAS
          ? `export { ${n} } from ${JSON.stringify(join(root, EXTRAS[n]))};`
          : `export { ${n} } from "three";`,
    )
    .join("\n");
}

/** { code, name } name = three.<hash>.js, so a new build never meets an old copy in a cache. */
export async function threeBundle(root) {
  const known = new Set(Object.keys(await import("three")));
  const names = namesUsed(join(root, "pitch/paint"));
  const out = await build({
    stdin: { contents: entry(names, known, root), resolveDir: root, loader: "js" },
    bundle: true,
    format: "esm",
    target: "es2022",
    minify: true,
    legalComments: "none",
    write: false,
    logLevel: "silent",
  });
  const code = out.outputFiles[0].text;
  return {
    code,
    name: `three.${createHash("sha256").update(code).digest("hex").slice(0, 10)}.js`,
  };
}
