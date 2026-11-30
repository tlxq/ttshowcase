#!/usr/bin/env bash
# build-first.sh <pass> <mise build task> <script> [args]: the saved-pass lookup runs BEFORE the build, so a check that
# already passed on these files skips without building anything. Otherwise: build, then run the script with the args.
# A named single check (any arg but --force and --all) is never skipped. --force runs it anyway.
set -euo pipefail
cd "$(dirname "$0")/../.."
pass="$1" build="$2" script="$3"
shift 3
named=""
for a in "$@"; do case "$a" in --force) export FORCE=1 ;; --all) ;; *) named="$a" ;; esac; done
# A whole run queues in the desk's test lane (~/.1dot testlane: `testlane status` shows who has it) from here to the
# end, so the build and the check both hold the slot and the pass lookup sees the files the run really starts with.
# A named single check doesn't queue (the quick loop). Inside a held slot (TESTLANE_HELD) or without testlane it just runs.
[ -n "$named" ] || [ -n "${TESTLANE_HELD:-}" ] || ! command -v testlane >/dev/null ||
  exec testlane run --name "ttshowcase $pass" -- "$PWD/tools/passes/build-first.sh" "$pass" "$build" "$script" "$@"
# The pitch asks its own runner first (it picks the checks, so a part has its own pass name, and a change with nothing
# for the pitch runs nothing): exit 0 = nothing to run, and nothing is built.
if [ "$pass" = pitch ]; then [ -n "$named" ] || ! "$script" --plan "$@" || exit 0
else [ -n "$named" ] || ! tools/passes/passes.sh skip "$pass" || exit 0; fi
mise run "$build"
exec "$script" "$@"
