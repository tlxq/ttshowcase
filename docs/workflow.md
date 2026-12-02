# Workflow

How a change goes from an idea to ttdevs.com. `mise run` lists every task; `mise.toml` says what each does.

## Setup

```sh
mise install        # Node, playwright-cli, vercel, osv-scanner at the pinned versions
mise run install    # npm packages
```

Works the same on both PCs. The browser checks need the graphics card; `tools/walk/graphics.sh` stops a run
that would draw in software.

## A session

1. `/start` in Claude Code, or by hand: a fresh branch off `master`, one change named.
2. Run it:
   - the site: `mise run dev` (live editing) or `mise run open` (the built page)
   - the paint pitch: `mise run pitch`, served on the Tailscale address for the T14s and the S23
3. Change one thing. Look at it on a laptop and on the phone.
4. Check (below), then `/ship`.

## Where a change goes

| Change | Where |
|---|---|
| A colour, size, space or speed | `src/design/tokens.css` first, with Tom's OK |
| Words on the site | `src/content/look.ts`; handwritten ones with `mise run write` into `src/content/hand` |
| The paint pitch | `pitch/paint.src.html` and its parts in `pitch/paint/` (order in `order.txt`); pictures in `pitch/assets` (CC0 or Tom's own, listed in `CREDITS.txt`) |
| A font | Never in git. `tools/pitch/build.mjs` fetches it into `.cache/fonts` |

## Checks

| Check | When | What |
|---|---|---|
| `mise run check` | Every PR (GitHub runs it; pre-push skips it) | Types, the guard hook's tests, lint, build, known holes in packages |
| `mise run walk` | A site change, before merge | The built page at laptop, tablet and phone sizes: look, line clearance, accessibility, speed |
| `mise run pitch:check` | A pitch change, before merge | 1440 and phone: the whole walk, the waits, each wall paints once, reduced motion, text contrast |
| `mise run pictures` | A change in how the site looks | Before/after pictures against `master` |

`mise run pitch:check` picks its checks from the changed files with `tools/pitch/check-map.json` and prints which
and why. A shared or unmapped file runs the whole set, and so does a change to the map, the runner or the shared
parts. A part's pass is saved under its own name, so it never counts as a pass of the whole set.
`mise run pitch:check --all` runs every check. It also measures what each check touches (`tools/pitch/coverage.mjs`)
and fails when the map misses a link. After a whole-set run that changed pictures or parts, run
`node tools/pitch/coverage.mjs record` and commit `tools/pitch/check-map.measured.json`.

A passing `mise run check`, `mise run walk` or `mise run pitch:check` is saved against the files it ran on
(committed or not) and the tool versions (`tools/passes`), shared by the main checkout and every worktree. The
same check on the same files is skipped; `--force` runs it anyway.

One name runs one check: `mise run walk a11y-phone`, `mise run pitch:check contrast`. A check that is red twice
is a real problem: read its output before changing anything. Frame speed on a laptop is proven here; touch and
phone speed on the S23.

Nothing runs beside a `pitch:check` or `walk`: the frame checks fail under load. Before the first build, look
for a run that is going (`pgrep -af tools/pitch/run.sh`) and for an open PR on the branch (`gh pr list`). Every
check serves `.cache/pitch` from disk, so build in your own worktree.

## Working rules

- Nothing runs beside a `pitch:check` or `walk`: frame checks fail under load. With several worktrees, use `TESTLANE_SLOTS=1` and save the output to a file.
- Build and probe in your own worktree, never the main checkout: a rebuild of `.cache/pitch` changes what a running check sees.
- Copy a build with `cp -rL`, never `cp -r`: `.cache/pitch/assets` links to `pitch/assets`, so a write into a linked copy overwrites the source.

## Visual work

- Order: build with only the checks for what changed, Tom's look on the link, his list fixed one cause at a
  time, the full `pitch:check` and `walk` once after "feels right", merge.
- A step is built in slices, one look each: first the main thing and how the camera meets it, then the light,
  then the surroundings. A slice is about 30 minutes of building.
- `mise run pitch:pair` ends every build round: the approved picture beside the build, and master beside the
  branch for the moments before and after the change.
- `mise run pitch:sheet` shows the whole walk: each moment on master and on the branch, laptop and phone, night
  and day. The design reviewer and Tom see it before Tom judges, so a change in one moment can't quietly hurt
  another. The reviewer's findings and Tom's go into the next round together.
- Browser checks run on the desk's graphics card: they prove look and frame speed on a laptop.
- After a Vercel env change and the next merge, prove the new value with curl, without printing the key.

## Pitch rounds

- One decision per round: one wall, one question, at most 4 options. Pictures show only that moment: one laptop
  and one phone per option. They jump straight to the moment instead of walking every scene before it.
- A prototype on a pitch branch gets no `pitch:check`. At most it gets the one check for what changed. The full
  `pitch:check` and walk run once, on the real build's PR.
- Before a round, check free memory. If it's under 8 GB, name what's holding it and ask before stopping
  anything. Picture generation (sd-cli) finishes before any browser starts.
- `/handover` deletes the session's scratch pictures, because `/tmp` uses memory.

## Pull request

- One branch and one PR per change. Commits: one line, Conventional Commits, lowercase, no AI attribution.
- GitHub runs `mise run check` on every PR; the PR says which desk checks passed (`Tested:`).
- A change in what you see waits for Tom on the T14s and the S23. Then squash merge.
- Merging into `master` deploys to ttdevs.com (Vercel). Nothing deploys from the terminal.
