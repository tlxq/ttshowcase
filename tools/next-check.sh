#!/usr/bin/env bash
# Proves the two public pages on the built site (out/), served by tools/serve.py: the front at / and the walk at /showcase
# answer 200 with no noindex, each with its own canonical and the walk's assets at /assets/; the old /next files are gone; no
# page links to the old addresses (their redirects are in vercel.json, which tools/header-check.sh checks).
# Part of `mise run check`, so GitHub runs it too. (Before go-live this proved /next was closed without its key.)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f out/showcase.html ] || { echo "next-check: no out/showcase.html. Run: mise run build" >&2; exit 1; }

port=$(python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
SERVE_DIR=out python3 -I tools/serve.py 127.0.0.1 "$port" >/dev/null 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null' EXIT
base="http://127.0.0.1:$port"
for _ in $(seq 1 50); do curl -fs "$base/" >/dev/null 2>&1 && break; sleep 0.1; done

fail=0
no() { echo "next-check: $*" >&2; fail=1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ -e out/next.html ] || [ -e out/next ] && no "out/ still has the old /next files (next.html or next/)"
front=$(curl -s -w '\n%{http_code}' "$base/")
[ "$(tail -1 <<<"$front")" = 200 ] || no "/ should be 200"
grep -q 'id="leave"' <<<"$front" && no "/ should be the front, not the walk"
grep -q '<link rel="canonical" href="https://ttdevs.com/">' <<<"$front" || no "/ should name https://ttdevs.com/ as its canonical"
grep -q 'noindex' <<<"$front" && no "/ should not say noindex"
grep -q 'application/ld+json' <<<"$front" || no "/ should carry the Person structured data"
page=$(curl -s -w '\n%{http_code}' "$base/showcase")
[ "$(tail -1 <<<"$page")" = 200 ] || no "/showcase should be 200"
grep -q 'id="leave"' <<<"$page" || no "/showcase should be the paint walk (tools/pitch/build.mjs --site)"
grep -q '<link rel="canonical" href="https://ttdevs.com/showcase">' <<<"$page" || no "/showcase should name https://ttdevs.com/showcase as its canonical"
grep -q 'noindex' <<<"$page" && no "/showcase should not say noindex"
# the last known numbers are in the page itself (tools/pitch/saved-numbers.mjs), not a file beside it that a deploy could leave out
grep -qE 'const SAVED_NUMBERS ?= ?\{("[a-z]+":\{("[a-z]+":[0-9]+,?)+\},?)*\};' <<<"$page" || no "/showcase should carry the saved numbers (const SAVED_NUMBERS = {...}, empty when the build had none)"
! grep -qE 'SAVED_NUMBERS ?= ?.*(token|ghp_|github_pat_)' <<<"$page" || no "/showcase's saved numbers hold something that is not a number"
[ "$(code "$base/assets/wall4_diff.jpg")" = 200 ] || no "the walk's pictures should be at /assets/"
for p in /next /next/front /look /wall; do
  [ "$(code "$base$p")" = 404 ] || no "$p has no page of its own any more (vercel.json redirects it); the build left one"
done
if grep -rlE 'href="/(next|look|wall)([/?#".])' out --include='*.html' >/dev/null; then
  no "a page links to an old address: $(grep -rlE 'href="/(next|look|wall)([/?#".])' out --include='*.html' | tr '\n' ' ')"
fi
[ "$fail" = 0 ] && echo "next-check: the front at /, the walk at /showcase, public, each with its canonical; no old files, no links to old addresses"
exit "$fail"
