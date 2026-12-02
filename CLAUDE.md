# ttshowcase

Tom's portfolio, the `tlxq` site, live at ttdevs.com. The repo is public.

Read `brief.md` for what it is and `docs/design.md` for how it looks and moves; its look register lists what Tom has called good and bad. The front is built against its Direction page (private; its link is in `~/.claude/plans/ttshowcase.md`).

## Rules
- One PR per change; small fixes go in one batch PR a day, a big visual moment gets its own. Squash merge. Merging into `master` deploys to ttdevs.com (Vercel); nothing deploys from the terminal.
- Before merge: GitHub's `mise run check` is green (it runs on every PR; pre-push skips it), and `mise run pitch:check` and the full `mise run walk` have each run once on the PR's final tree, on the desk. The PR names them. No night run.
- `mise run pitch:check` runs only the checks the changed files can affect; a part's pass never counts as the whole set. `--all` is for a release or when Tom asks. How it picks, the coverage guard and saved passes: `docs/workflow.md` › Checks.
- While building, run only the check for what you touched (`mise run pitch:check <name>`, `mise run walk <name>`). A visual branch gets no full run before Tom has looked.
- Nothing runs beside a `pitch:check` or `walk`: frame checks fail under load. With several worktrees, use `TESTLANE_SLOTS=1` and save the output to a file.
- Build and probe in your own worktree, never the main checkout: a rebuild of `.cache/pitch` changes what a running check sees.
- Copy a build with `cp -rL`, never `cp -r`: `.cache/pitch/assets` links to `pitch/assets`, so a write into a linked copy overwrites the source.
- Claude starts the branch's server (`showcase pitch` in the worktree, or `showcase look <branch>`; both reload on save) and ends the message with its Tailscale link. Tom never starts a server. Name work by its title, not only a PR number.
- The last look before merge: `mise run next preview [PR#]` (link and QR). Previews stay closed to everyone else.
- Colours, sizes, spacing and speeds come from `src/design/tokens.css`. A new value goes there first, with Tom's OK.
- `docs/design.md` says which `workflow:signum` rules this site replaces.
- No `.md` file in this repo changes without Tom reading its text.
- Stand-in photos stay out of git and off the real site.
- A Vercel env var: the guard blocks `vercel env` for Claude, and a secret never passes through the chat. Tom saves the value in Pass and runs the change in his own terminal from the synced key file.
- Commit on the PC, never over ssh: commits are signed. Branches from the old history (no merge base with `master`; bundles in `~/.local/share/ttshowcase/`) are never pushed.

## Visual work
Read `docs/workflow.md` › Visual work before a visual step and › Pitch rounds before a pitch round.
- One moment at a time: name the cause, change one thing, Tom judges. No rounds of options.
- Before anything is made, the idea passes the Direction page's recruiter gate.
- Tom gets the look link as soon as a build runs, with one line on what is known to be rough. The design reviewer reads at the same time. It can't open the Direction page: put the text that matters for the moment in its brief.
- Every build round ends with `mise run pitch:pair`, every visual step with `mise run pitch:sheet`. The builder looks before reporting.
- A visual step ends when Tom says it feels right on laptop and phone. Touch and phone speed are proven on the S23 (`docs/s23.md`).

## Pointers
- Run it: `mise run open`. Format: `mise run format`. The walk: `mise run next` (live) or `mise run next dev`. A release: `mise run release minor` (or major, patch).
- Plan and the never-public list: `~/.claude/plans/ttshowcase.md`, private.
- Logo and brand: `~/.1dot/kit/brand`.
