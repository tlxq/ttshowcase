/**
 * The daily sweep of the tag store, so what the privacy page promises (a waiting tag deleted at 30 days, the scrambled
 * address cleared, a block ended after 30 days) holds when nobody sends or opens the admin list. Vercel Cron calls
 * GET /api/sweep once a day (vercel.json "crons"; on the Hobby plan the time is only approximate) with
 * `Authorization: Bearer $CRON_SECRET`. It runs the same db.sweep() as a send and the admin list (api/tags.ts).
 *
 *   GET /api/sweep → 200 { swept: { tags, sends, blocks } }, 401 without the right secret or when CRON_SECRET isn't set,
 *                    503 when the store isn't set up
 *
 * Settings in Vercel: CRON_SECRET, TAGS_DATABASE_URL (or DATABASE_URL). Tests: src/tags/sweep.test.ts.
 */
import { neon } from "@neondatabase/serverless";
import { dbUrl } from "../src/tags/dbUrl.ts";
import { sameKey } from "../src/tags/admin.ts";
import { store, type Swept } from "./tags.ts";

export type SweepDeps = { secret: string | undefined; sweep: (() => Promise<Swept>) | null };

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function sweepHandler(deps: () => SweepDeps) {
  return async function GET(request: Request): Promise<Response> {
    const d = deps();
    const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    // fails closed: no CRON_SECRET set means nobody gets in
    if (!d.secret || !given || !sameKey(given, d.secret))
      return json({ error: "unauthorized" }, 401);
    if (!d.sweep) return json({ error: "not-set-up" }, 503);
    const swept = await d.sweep();
    console.log(
      `sweep: deleted ${swept.tags} waiting tags, ${swept.sends} send rows, ${swept.blocks} ended blocks`,
    );
    return json({ swept });
  };
}

const live = sweepHandler(() => {
  const url = dbUrl();
  return {
    secret: process.env.CRON_SECRET,
    sweep: url ? () => store(neon(url)).sweep() : null,
  };
});

export function GET(request: Request) {
  return live(request);
}
