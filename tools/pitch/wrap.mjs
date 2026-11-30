// Wraps one pitch check (or sheet script) for playwright-cli run-code so it needs no network (S-flake, 11-27: tour-phone and
// tagsfull-phone failed on ERR_NETWORK_CHANGED because three.js came from jsDelivr).
//  - the page's pinned three.js files (pitch/paint.src.html) are answered from tools/pitch/vendor/three-0.147.0/, byte for byte what jsDelivr serves;
//  - any other request that leaves this PC is stopped and fails the run: "a check made an outside request: <urls>".
// The live site and the page itself are unchanged: the page still asks jsDelivr; only the checks' browser answers for it.
// It also gives every check the one start step, tipBucket(page): wait until the bucket is full (dataset.readyAt: the intro fills
// it at the end of its film; before that a click only skips the film), then click the bucket, not the middle: only it tips (11-25).
// tipBucket(page, { film: false }) is for a check that is not about the start: it opens the page with noFilm(url) (the page's own ?intro=old start: no film, the bucket fills in about a second)
// and, before it tips, waits for the state the film's 12 s give a visitor: the start's and the walk's files all in (LOADER) and every shader built (dataset.warmDrained). The default stays the real film.
// Reduced motion: no fill to wait for, and no start screen, nothing to tip.
// --cover (a whole-set run, never a frame-speed check): the page's script coverage and the /assets/ files it asked for are added to the
// result as "cov" (tools/pitch/coverage.mjs reads it). Counted from the page's load event on, so what every page load runs is not counted.
// Usage: node tools/pitch/wrap.mjs <script.js> [--cover] > wrapped.js   (the script is an `async page => {...}` function that returns a JSON string)
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const VENDOR = join(dirname(fileURLToPath(import.meta.url)), "vendor", "three-0.147.0");
export const CDN = "https://cdn.jsdelivr.net/npm/three@0.147.0/";

// V8 precise coverage through the browser's own debugging line; a take after a page's load drops what the load ran (calls reset on every take)
const COVER_START = `  const cdp = await page.context().newCDPSession(page), covScripts = {}, covAssets = new Set(), covLen = {};
  cdp.on('Debugger.scriptParsed', e => { if (e.url.startsWith('http://127.0.0.1') && e.length >= 20000) covLen[e.scriptId] = e.length; });
  await cdp.send('Debugger.enable'); await cdp.send('Profiler.enable'); await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
  const take = async keep => { const r = await cdp.send('Profiler.takePreciseCoverage'); if (!keep) return;
    for (const s of r.result) { const len = covLen[s.scriptId]; if (!len) continue; const set = covScripts[len] || (covScripts[len] = new Set());
      for (const f of s.functions) { const g = f.ranges[0]; if (g.count > 0 && g.endOffset - g.startOffset < len * 0.9) set.add(g.startOffset); } } };
  for (const m of ['goto', 'reload']) { const orig = page[m].bind(page); page[m] = async (...a) => { await take(true); const r = await orig(...a); await take(false); return r; }; }
  page.on('request', r => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1' && u.pathname.startsWith('/assets/')) covAssets.add(u.pathname); });
`;
const COVER_END = `  let cov = null; try { await take(true); cov = { scripts: Object.fromEntries(Object.entries(covScripts).map(([k, v]) => [k, [...v]])), assets: [...covAssets] }; await cdp.detach(); } catch {}
`;

export function wrap(script, vendor = VENDOR, cover = false) {
  return `async page => {
  const outside = [];
  const CDN = ${JSON.stringify(CDN)}, VENDOR = ${JSON.stringify(vendor)}, FILES = ${JSON.stringify(readdirSync(vendor))};
  await page.context().route(u => !/^(about|data|blob):/.test(u.href) && !['127.0.0.1', 'localhost'].includes(u.hostname), route => {
    const url = route.request().url(), name = url.split('/').pop().split('?')[0];
    if (url.startsWith(CDN) && FILES.includes(name)) return route.fulfill({ path: VENDOR + '/' + name, contentType: 'text/javascript' }); // a pinned file with no copy here is an outside request like any other
    outside.push(url); return route.abort('blockedbyclient');
  });
  const noFilm = u => u + (u.includes('?') ? '&' : '?') + 'intro=old';
  const filmGone = async p => { if (!/[?&]intro=old/.test(p.url())) throw new Error('tipBucket(page, { film: false }) needs the page opened with noFilm(url)');
    await p.waitForFunction(() => { const L = window.__loader, still = matchMedia("(prefers-reduced-motion: reduce)").matches; return L && L.complete("start") && L.complete("walk") && (document.documentElement.dataset.warmDrained || still); }, null, { timeout: 40000 }); };
  const bucketFull = (p, o = {}) => (o.film === false ? filmGone(p) : Promise.resolve()).then(() => p.waitForFunction(() => { const b = window.bucketAt && window.bucketAt(), still = matchMedia("(prefers-reduced-motion: reduce)").matches; return b && (b.x > 0 ? (document.documentElement.dataset.readyAt || still) && b : still && getComputedStyle(document.querySelector(".start")).display === "none" && b); }, null, { timeout: 40000 }).then(h => h.jsonValue()))
  const tipBucket = (p, o) => bucketFull(p, o).then(b => p.mouse.click(b.x, b.y));
${cover ? COVER_START : ""}  let out, thrown;
  try { out = await (
${script}
  )(page); } catch (e) { thrown = e; }
${cover ? COVER_END : ""}  const withCov = s => { if (!${cover ? "cov" : "null"}) return s; try { return JSON.stringify({ ...JSON.parse(s), cov }); } catch { return s; } };
  const said = outside.length ? 'a check made an outside request: ' + [...new Set(outside)].join(' ') : '';
  if (thrown) { if (!said) throw thrown; return JSON.stringify({ errs: [said, 'the check stopped with: ' + String(thrown && thrown.message || thrown).slice(0, 300)] }); }
  if (!said) return withCov(out);
  let res; try { res = JSON.parse(out); } catch {}
  if (res && Array.isArray(res.errs)) { res.errs.push(said); return withCov(JSON.stringify(res)); }
  return JSON.stringify({ errs: [said, 'the check returned something that is not a result: ' + String(out).slice(0, 200)] });
}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  const cover = process.argv.includes("--cover");
  if (!file) {
    console.error("Usage: node tools/pitch/wrap.mjs <script.js>");
    process.exit(2);
  }
  process.stdout.write(wrap(readFileSync(file, "utf8"), VENDOR, cover));
}
