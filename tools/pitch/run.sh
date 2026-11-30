#!/usr/bin/env bash
# Walks the paint pitch (.cache/pitch/paint.html, and the front page front.html: checks front*) with playwright-cli at 1440 x 900 and on a phone (Pixel, 412 wide)
# and prints one JSON result per check. Pictures: .cache/shots/pitch-*.png.
# Behaviour checks run 4 at a time (JOBS=n), each with its own browser session, page server and tag store. The checks
# that time the pour or measure frame speed (FRAME_CHECKS) run alone afterwards: side by side they would disturb each other.
# The output is one line per check in a fixed order. Only the checks the changed files can affect run (tools/pitch/pick.mjs,
# tools/pitch/check-map.json); --all (or PITCH_ALL=1, the night run) runs every one. A pass is saved against the files it ran
# Coverage guard (tools/pitch/coverage.mjs): a whole-set run also records which paint parts and pictures each check touches (.cache/pitch/measured-map.json) and fails when one is not linked in the map; node tools/pitch/coverage.mjs record keeps the numbers in git.
# on (tools/passes): the whole set as "pitch", a part under its own name, so a part never counts as the whole set.
# Runs on the graphics card (tools/walk/graphics.sh stops it otherwise). Phone speed and touch are proven on the S23.
# Usage: run.sh [check-name] [--all] [--force], e.g. run.sh contrast-phone. --plan (build-first.sh) only asks: exit 0 when
# nothing needs to run (a "none" change or a saved pass), so the build is not made for nothing.
set -u
only=""
all="${PITCH_ALL:-}"
plan=""
for a in "$@"; do
  case "$a" in
    --force) export FORCE=1 ;;
    --all) all=1 ;;
    --plan) plan=1 ;;
    *) only="$a" ;;
  esac
done
cd "$(dirname "$0")/../.."
root="$PWD"
names="startbytes startreveal startslow startfail startfilm streetup lateload lateabort stripe tour garage site waits epanums nogithub endwaits replay2 reduced contrast plates framed tagsfull scrollup pickspot space grow tagit tagstore admin nogl startkey startclick startload fall shape pageinfo front frontstill frontpace inventory" # front*: the front page (front.html)
passkey=pitch
mode=all
if [ -z "$only" ]; then
  if [ -n "$all" ]; then line="Running all $(echo $names | wc -w) checks (--all)."
  else # the checks the changed files can affect: mode, names, one sentence, the pass name
    { read -r mode; read -r picked; read -r line; read -r passkey; } < <(node tools/pitch/pick.mjs $names)
    [ -n "$mode" ] || { echo "Couldn't pick the checks (tools/pitch/pick.mjs failed)" >&2; exit 1; }
    [ "$mode" = all ] || names="$picked"
  fi
  [ -n "$plan" ] || echo "$line" # a plan (build-first.sh, before the build) only speaks when nothing will run
  [ "$mode" != none ] || { [ -z "$plan" ] || echo "$line"; exit 0; }
  # A run that already passed on these files and these tool versions is skipped (tools/passes); --force runs it.
  # A whole pass also covers a part.
  if [ "$passkey" != pitch ] && [ -z "${FORCE:-}" ] && tools/passes/passes.sh has pitch; then echo "pitch: the whole set already passed on these files, skipped"; exit 0; fi
  ! tools/passes/passes.sh skip "$passkey" || exit 0
fi
[ -z "$plan" ] || exit 1 # --plan: exit 0 = nothing to run (said why), 1 = run it
[ -f .cache/pitch/paint.html ] || { echo "Couldn't find the pitch build. Run: mise run pitch:build" >&2; exit 1; }
grep -q "const SAVED_NUMBERS = {};" .cache/pitch/paint.html || { echo "The pitch build carries saved numbers, which the checks must not see. Run: PITCH_NUMBERS=off mise run pitch:build (mise run pitch:check does it)" >&2; exit 1; }
mkdir -p .cache/shots .cache/walk
. tools/walk/graphics.sh || exit 1

measure=""; { [ -z "$only" ] && [ "$mode" = all ]; } || [ -n "${PITCH_COVER:-}" ] && measure=1 # PITCH_COVER=1 also measures one named check (to try the guard); a whole-set run measures what each check touches and holds it against the map (tools/pitch/coverage.mjs)
FRAME_CHECKS=" startbytes streetup lateload waits endwaits tagsfull frontpace "
JOBS="${JOBS:-4}"
out=$(mktemp -d)
trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$out"' EXIT

free_port() { python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'; }

job() { # check, then "desktop" or "phone": its own servers and browser session; writes $out/<name>.line and .rc
  local name="$1-$2" s="pitch-$1-$2" result script=".cache/walk/pitch-$1-$2.js" port tport tags srv
  port=$(free_port)
  tport=$(free_port)
  ADMIN_KEY=local-pitch-admin-key-0123456789abcdef node tools/tags/local.mjs "$tport" >/dev/null 2>&1 & # this check's own tag store (in memory, no mail)
  tags=$!
  TAGS_PORT="$tport" SERVE_DIR=.cache/pitch python3 -I tools/serve.py 127.0.0.1 "$port" >/dev/null 2>&1 &
  srv=$!
  for _ in $(seq 1 50); do
    curl -fs "http://127.0.0.1:$port/paint.html" >/dev/null 2>&1 && curl -fs "http://127.0.0.1:$port/api/tags" >/dev/null 2>&1 && break
    sleep 0.1
  done
  local page="paint.html?hour=23"; case "$1" in front*) page=front.html ;; esac # the clock light (Tom 11-23): the checks walk at night, the start's own light; contrast walks at noon too
  budget=$(node -p 'JSON.stringify(require("./tools/walk/budget.json").pitchStart.limits)')
  standin=$(tr -d '\n' < tools/pitch/standin-numbers.json)
  scene=$(tr -d '\n ' < tools/pitch/scene.json)
  # the site's real policy for a page (tools/csp/manifest.mjs), with inline scripts allowed: startreveal sends it with the page, so a directive that stops the start's film or pictures fails it here, not only on the deployed preview (11-30)
  csp=$(node -e 'import("./tools/csp/manifest.mjs").then(m => console.log(JSON.stringify(m.policy([]).replace("script-src ", "script-src \x27unsafe-inline\x27 "))))')
  # wrap.mjs: three.js is answered from tools/pitch/vendor (no network needed), and any other outside request fails the check
  local cover=""; [ -n "$measure" ] && case "$FRAME_CHECKS" in *" $1 "*) ;; *) cover=--cover ;; esac # coverage: not in a frame-speed check, so its numbers stay as they were
  sed -e "s#__BUDGET__#$budget#g" -e "s#__URL__#http://127.0.0.1:$port/$page#g" -e "s#__SHOTS__#$root/.cache/shots/#g" -e "s#__STANDIN__#$standin#g" -e "s#__SCENE__#$scene#g" -e "s#__CSP__#$csp#g" "tools/pitch/checks/$1.js" | node tools/pitch/wrap.mjs /dev/stdin $cover > "$script"
  if [ "$2" = phone ]; then playwright-cli -s="$s" open --mobile >/dev/null 2>&1
  else playwright-cli -s="$s" open >/dev/null 2>&1 && playwright-cli -s="$s" resize 1440 900 >/dev/null; fi
  # The walls' live numbers come from this site's /api/github, which asks GitHub (60 anonymous asks an hour per address): a whole run would use
  # that up. So the checks answer it with no numbers: nothing is drawn, which is also the page's own "no answer" look. (The real numbers are
  # looked at by eye, in the pictures; the nogithub check proves the page never asks GitHub itself.)
  playwright-cli -s="$s" route "**/api/github" --status=200 --body='{}' >/dev/null 2>&1
  # a frame-speed check holds the graphics card's short slot while it measures (tools/passes/gpu-slot.sh); the others run at once beside whatever else runs
  local lead=(); case "$FRAME_CHECKS" in *" $1 "*) lead=(tools/passes/gpu-slot.sh "pitch $1-$2") ;; esac
  result=$("${lead[@]}" playwright-cli --raw -s="$s" run-code --filename="$root/$script" 2>&1 | grep -v '^$' | tail -1)
  playwright-cli -s="$s" close >/dev/null 2>&1
  [ -z "$cover" ] || result=$(printf '%s' "$result" | node tools/pitch/coverage.mjs split "$out/$name.cov") # the coverage goes to its own file, the line stays as it was
  kill "$srv" "$tags" 2>/dev/null
  case "$result" in
    '"{\"errs\":[],'*) echo "$name: $result" > "$out/$name.line"; echo 0 > "$out/$name.rc" ;;
    *) echo "$name: FAILED $result" > "$out/$name.line"; echo 1 > "$out/$name.rc" ;;
  esac
}

parallel=""
alone=""
for c in $names; do
  for d in desktop phone; do
    [ -z "$only" ] || [ "$only" = "$c-$d" ] || [ "$only" = "$c" ] || continue
    case "$FRAME_CHECKS" in *" $c "*) alone="$alone $c-$d" ;; *) parallel="$parallel $c-$d" ;; esac
  done
done
[ -n "$parallel$alone" ] || { echo "Couldn't find a check named $only. Names: $names, each also as <name>-desktop or <name>-phone" >&2; exit 2; }

running=0
for n in $parallel; do
  job "${n%-*}" "${n##*-}" &
  running=$((running + 1))
  if [ "$running" -ge "$JOBS" ]; then wait -n; running=$((running - 1)); fi
done
wait
for n in $alone; do job "${n%-*}" "${n##*-}"; done

failed=0
for c in $names; do
  for d in desktop phone; do
    [ -f "$out/$c-$d.line" ] || continue
    cat "$out/$c-$d.line"
    [ "$(cat "$out/$c-$d.rc")" = 0 ] || failed=1
  done
done
if [ -n "$measure" ]; then # the guard: a check that used a file the map does not link it to fails the run
  node tools/pitch/coverage.mjs report "$out" "$names" || failed=1
fi
[ -n "$only" ] || [ "$failed" != 0 ] || tools/passes/passes.sh save "$passkey"
exit "$failed"
