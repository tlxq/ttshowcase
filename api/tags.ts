/**
 * The visitor wall's tags. A visitor picks a spot, draws one tag and sends it. Their own browser keeps the tag
 * and shows it on their wall at once, as if it were up; everyone else sees it only after Tom approves it from
 * the mail he gets. While it waits, it holds its spot: nobody else can tag over it. Tom's Remove deletes it,
 * which frees the spot and lets that visitor tag again. An approved tag holds its spot too (Tom 11-27): no visitor
 * tags over another's tag; when the wall's tag area is full, the page lets it grow along the wall. No accounts: one tag per device id, and a scrambled
 * address stops robots (a few a day per address).
 *
 *   GET  /api/tags                      approved tags (oldest first) + the spots waiting tags hold
 *   GET  /api/tags?ids=a                whether the visitor's own tag is still there: waiting or up
 *   POST /api/tags                      send { name, device, spot, strokes } → { id }; Tom gets a mail with a review link
 *   GET  /api/tags?review=<id>&sig=…    Tom's review page: the tag drawn, Approve and Remove
 *   POST /api/tags?review=<id>&sig=…&do=approve|remove|block
 *   POST /api/tags                      { do: "takedown", id, device }: the visitor takes their own tag down (the device must match the row's)
 *   GET/POST /api/tags?takedown=<id>&sig=…  the visitor's own take-down link (signed apart from the review link; the send's answer carries it)
 *
 * A tag sits on one wall (Tom 11-29): "street" (the long wall, z = 0) or "workshop" (the workshop's back wall). A visitor's tag is always the street
 * wall's visitor area; only Tom's own tags (POST ?admin=1) may be on the workshop wall, or anywhere else on the street wall. Rows from before the
 * column existed read as "street".
 *
 *   GET  /api/tags?admin=1              with Tom's cookie (api/admin.ts): every tag, waiting ones too, with its status; else the public answer
 *   POST /api/tags?admin=1              with Tom's cookie, the header X-Admin: 1 and this site as Origin: { do: "approve" | "remove" | "update" | "create", ... }
 *
 * The review link is signed (TAG_SECRET), so only the mail opens it. Approving needs a button press: mail
 * scanners open links but never press buttons. Settings in Vercel: TAGS_DATABASE_URL (the site's own role: read and write on the tag tables only; DATABASE_URL, the Neon owner address, is the fallback), TAG_SECRET,
 * RESEND_API_KEY, CONTACT_TO, CONTACT_FROM, and ADMIN_KEY for Tom's own wall. Table: tools/tags/schema.sql. Tests: src/tags/tags.test.ts,
 * and src/tags/tags.db.test.ts on a real Postgres (`mise run tags:db`).
 */
import { checkBotId } from "botid/server";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fromOurPage, isAdmin, usable } from "../src/tags/admin.ts";
import { dbUrl } from "../src/tags/dbUrl.ts";

/** A tag nobody approved or removed in this many days is deleted (on each send and each admin list load, and once a day by the cron in api/sweep.ts). */
export const WAITING_DAYS = 30;
/** How long "Remove and block" keeps a device and an address from sending tags. */
export const BLOCK_DAYS = 30;
/** Tags one address may send in a day: a family or an office on one Wi-Fi still fits, a robot doesn't. */
export const PER_ADDRESS = 5;
/** Waiting tags Tom hasn't looked at yet; past this, sending stops until he does, so his inbox can't flood. */
export const MOST_WAITING = 50;
/** Approved tags the wall gets: more than the visitor area fits (40), the oldest are painted over anyway. */
export const LIST_MOST = 60;
/** Approved tags of Tom's on the workshop's back wall the public answer carries: its own count, so his tags never take the street's 60 slots. */
export const SHOP_MOST = 20;
/**
 * What one tag may hold. The pitch's tag tool and its loader use the same numbers: tools/pitch/build.mjs puts
 * them into the page, so the two can't drift apart (src/tags/tags.test.ts checks the tool ids too).
 */
export const TAG_LIMITS = {
  strokes: 80,
  points: 4000,
  drips: 200,
  dripsTotal: 400, // a whole tag: real drawing makes a few to a few dozen
  dripMm: 1000,
  dripSide: 50,
  name: 24,
  tools: ["skinny", "fat", "mop", "chisel", "pen"],
};

/** Where the wall is on the site: the mail's second link opens it on the wall itself. One constant, so the launch can move it. */
export const WALL_PATH = "/showcase";

/**
 * How low a tag's middle may sit. A visitor's frame is kept inside the visitor area (the pitch's AREA: the wall's ground, -2.2 m, plus
 * 0.4 m, so the middle is at least half a frame height above that); the floor is that with a margin. Tom may go lower, anywhere on the wall.
 * src/tags/admin.test.ts checks the ground against the pitch's own.
 */
/**
 * The size of a visitor's tag: the page's one frame (pitch/paint/60-pick.js FRAME; src/tags/tags.test.ts checks it against the page).
 * The server sets it, whatever was sent: a sent 6 x 4 m spot would hold much of the wall. Tom's own tags keep their freedom.
 */
export const VISITOR_FRAME = { w: 2.4, h: 1.35 };
/** One wall, one queue: the lock a send takes while it checks the spot and stores the tag (any fixed number, only this table's sends use it). */
const TAGS_LOCK = 71_128;
export const WALL_GROUND = -2.2;
export const VISITOR_Y_MIN = WALL_GROUND + 0.4 - 1.35 / 2 - 0.1;

/** The walls a tag may hang on (the column `wall`, tools/tags/schema.sql). */
export type Wall = "street" | "workshop";
export const WALLS: readonly Wall[] = ["street", "workshop"];
/**
 * Where each wall has a surface, in metres (the pitch's numbers: pitch/paint/00-setup.js and 40-moments.js; src/tags/admin.test.ts checks them
 * against the page). A tag's whole box (its middle, half its size each way) must lie on it. The street wall runs from the start (WX - WW / 2)
 * to the end wall (END_X): down to the workshop floor (G3) minus the wall's foot, up to the wall's top (WALL_TOP) until x = lowFrom (where the
 * first wall ends); past it the last wall is lower (lowTop). Where the workshop's two doors are open the wall has no surface (doors). The workshop's back wall stands at z = WZ
 * between the room's ends, from its floor (G3) up to its ceiling.
 */
export const WALL_BOUNDS = {
  street: { x0: -21, x1: 104, y0: -6.4, y1: 7.8, lowFrom: 69, lowTop: 4.2 },
  workshop: { x0: 34.5, x1: 67.5, y0: -5.8, y1: -1.4 },
};
export const DOORS = {
  x: [
    [35.6, 40.6],
    [62.7, 67.1],
  ] as [number, number][],
  top: -5.8 + 3.3,
};
/**
 * The part of the street wall a visitor may tag: the pitch's AREA from its widest growth (the wall's left end plus 0.5 m) to its right edge, up to
 * 1 m under the wall's top. The page grows the area step by step; the server allows the whole of it, so a tag from a page that grew it is never refused.
 */
export const VISITOR_AREA = { x0: -20.5, x1: 8.5, y1: 6.8 };
/** A millimetre or so of slack for a box the page computed in floating point. */
const EDGE = 0.01;

export type Status = "waiting" | "up";
/** Where the tag sits on the wall, in metres: its middle, its size, and how far it is turned. */
export type Spot = { x: number; y: number; w: number; h: number; turn: number };
/**
 * One stroke as the tag tool makes it, with its own tool and colour. pts is [u, v, ms, pressure, ...], four numbers a
 * point: u and v in tag pixels (320 a metre, the frame is 2.4 x 1.35 m), ms since the tag was started, pressure 0..1
 * with two decimals (the tool's own number; a mouse is 0.5). dr is the drips: [index into pts, length in mm, side offset in px].
 */
export type Stroke = { tool: string; col: string; seed: number; pts: number[]; dr: number[][] };
export type NewTag = { name: string; strokes: Stroke[]; wall: Wall } & Spot;
/** A spot with the wall it is on; a row from before the wall column has none, which reads as the street's. */
export type Placed = Spot & { wall?: Wall };
export const wallOf = (t: { wall?: unknown }): Wall =>
  t.wall === "workshop" ? "workshop" : "street";
export type Tag = NewTag & { id: string; created_at: string };

/** What one sweep deleted. */
export type Swept = { tags: number; sends: number; blocks: number };

/** Everything the handlers need from the outside, so the tests can run them without a database or mail. */
export type Deps = {
  db: {
    /** Tags this device has on the wall or waiting (a removed tag is deleted, so it doesn't count). */
    byDevice(device: string): Promise<number>;
    /** Tags sent from this address in the last day, removed ones included. */
    byAddress(ipHash: string): Promise<number>;
    waiting(): Promise<number>;
    /** Spots held by waiting tags: nobody may tag over them until Tom decides. The public list shows where they are, never the tags. */
    held(): Promise<Placed[]>;
    /** Every spot a tag has, waiting or approved: a visitor's new tag may overlap none of them (Tom 11-27). */
    taken(): Promise<Placed[]>;
    /**
     * Stores the tag unless its spot overlaps another tag's, as ONE step: two sends for the same spot at the same moment
     * can't both get in. The new tag's id, "spot-taken", or "one-tag" when this device already has one.
     */
    insert(
      tag: NewTag & { device: string; ip_hash: string },
    ): Promise<string | "one-tag" | "spot-taken">;
    /** Deletes waiting tags older than WAITING_DAYS, send rows older than a day and blocks that have ended; says how many of each. Run on each send, each admin list load and daily by api/sweep.ts. */
    sweep(): Promise<Swept>;
    /** A visitor takes their own tag down: deleted only when the id and the device both match (never a "tom:" device). True when one went. */
    takeDown(id: string, device: string): Promise<boolean>;
    /** Takes back the address's latest send: the tag never reached Tom (the mail failed), so it must not use up the day's quota. */
    refund(ipHash: string): Promise<void>;
    drop(id: string): Promise<void>;
    /** When the block on this device or this scrambled address ends (the later one), as an ISO time; null when neither is blocked right now. */
    blocked(device: string, ipHash: string): Promise<string | null>;
    /** Deletes the tag and blocks these devices and addresses, as ONE step: the block goes in first, so a tag is never gone with its sender free. */
    dropAndBlock(
      id: string,
      entries: { kind: "device" | "address"; value: string }[],
      days: number,
    ): Promise<void>;
    /** Blocks these devices and addresses for this many days from now; blocking again moves the time. */
    block(entries: { kind: "device" | "address"; value: string }[], days: number): Promise<void>;
    get(id: string): Promise<(Tag & { status: Status }) | null>;
    approve(id: string): Promise<void>;
    /** Tom's wall: every waiting tag and the newest approved ones, oldest first. */
    everything(most: number): Promise<(Tag & { status: Status; device?: string })[]>;
    /** Tom moved, sized or turned a tag. */
    update(id: string, spot: Spot): Promise<void>;
    /** Tom's own tag: no address, no count, no mail; its device starts with "tom:". */
    insertUp(
      tag: NewTag & { device: string; status: Status; id?: string; created_at?: string },
    ): Promise<string>;
    /** A tag's whole row, the device too: only Tom's Remove and Undo use it. */
    full(
      id: string,
    ): Promise<(Tag & { status: Status; device: string; ip_hash?: string | null }) | null>;
    /** The newest approved tags on one wall, oldest first. */
    up(most: number, wall: Wall): Promise<Tag[]>;
    statuses(ids: string[]): Promise<{ id: string; status: Status }[]>;
  };
  mail(subject: string, text: string): Promise<boolean>;
  /** A person sent this, not a robot (Vercel BotID). Missing = no check (the tests). */
  human?(): Promise<boolean>;
  secret: string;
  /** Tom's key (ADMIN_KEY); without it nothing on the admin side answers. */
  adminKey?: string | null;
};

const json = (body: unknown, status = 200) => Response.json(body, { status });
const sha = (s: string) => createHash("sha256").update(s).digest("base64url");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The link that takes one tag down (shown once to its visitor). Its own purpose prefix: a review signature can't open it, nor the other way. */
export function signDown(secret: string, id: string): string {
  return createHmac("sha256", secret)
    .update("takedown:" + id)
    .digest("base64url");
}
function signedDown(secret: string, id: string, sig: string | null): boolean {
  if (!sig || !UUID.test(id)) return false;
  const a = Buffer.from(signDown(secret, id)),
    b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sign(secret: string, id: string): string {
  return createHmac("sha256", secret)
    .update("review:" + id)
    .digest("base64url");
}

export function signed(secret: string, id: string, sig: string | null): boolean {
  if (!sig || !UUID.test(id)) return false;
  const a = Buffer.from(sign(secret, id)),
    b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Two spots overlap when they are on the same wall and their boxes do (the small turn is left out: a tag's box already has air around it). */
export function overlaps(a: Placed, b: Placed): boolean {
  return (
    wallOf(a) === wallOf(b) &&
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 &&
    Math.abs(a.y - b.y) < (a.h + b.h) / 2
  );
}

const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

const whole = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && num(v, lo, hi);

/**
 * The strokes of a sent tag as they are stored, or null when one is wrong. Same rules as the pitch's loader. Points and
 * times are whole numbers, pressure has two decimals, drips are whole numbers: a tag stays a few KB.
 */
export function readStrokes(raw: unknown): Stroke[] | null {
  const L = TAG_LIMITS;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > L.strokes) return null;
  const strokes: Stroke[] = [];
  let points = 0,
    dripsAll = 0;
  for (const s of raw as Record<string, unknown>[]) {
    if (!s || typeof s !== "object") return null;
    if (typeof s.tool !== "string" || !L.tools.includes(s.tool)) return null;
    const col = typeof s.col === "string" ? s.col.toLowerCase() : "";
    if (!/^#[0-9a-f]{6}$/.test(col)) return null;
    if (!whole(s.seed, 0, 2147483647)) return null;
    const p = s.pts;
    if (!Array.isArray(p) || p.length < 4 || p.length % 4) return null;
    const pts: number[] = [];
    for (let i = 0; i < p.length; i += 4) {
      const [u, v, ms, pr] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      if (
        !num(u, -10000, 10000) ||
        !num(v, -10000, 10000) ||
        !num(ms, 0, 3600000) ||
        !num(pr, 0, 1)
      )
        return null;
      pts.push(
        Math.round(u as number),
        Math.round(v as number),
        Math.round(ms as number),
        Math.round((pr as number) * 100) / 100,
      );
    }
    points += pts.length / 4;
    if (points > L.points) return null;
    const dr: number[][] = [];
    if (s.dr !== undefined) {
      if (!Array.isArray(s.dr) || s.dr.length > L.drips) return null;
      dripsAll += s.dr.length;
      if (dripsAll > L.dripsTotal) return null;
      for (const d of s.dr) {
        if (!Array.isArray(d) || d.length !== 3) return null;
        if (!whole(d[0], 0, pts.length - 1) || (d[0] as number) % 4) return null;
        if (!num(d[1], 0.5, L.dripMm - 0.5) || !num(d[2], -L.dripSide + 0.5, L.dripSide - 0.5))
          return null;
        dr.push([d[0] as number, Math.round(d[1] as number), Math.round(d[2] as number)]);
      }
    }
    strokes.push({ tool: s.tool, col, seed: s.seed as number, pts, dr });
  }
  return strokes;
}

/** Whether a box (middle and size, metres) lies on the wall's surface: inside its edges, and where the street wall has doors, not in them. */
export function onWall(wall: Wall, { x, y, w, h }: Spot): boolean {
  const b = WALL_BOUNDS[wall],
    [l, r, d, u] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  if (l < b.x0 - EDGE || r > b.x1 + EDGE || d < b.y0 - EDGE || u > b.y1 + EDGE) return false;
  if (wall === "workshop") return true;
  const s = WALL_BOUNDS.street;
  if (r > s.lowFrom + EDGE && u > s.lowTop + EDGE) return false; // past the first wall's end the wall is lower
  return !DOORS.x.some(([a, c]) => l < c - EDGE && r > a + EDGE && d < DOORS.top - EDGE);
}

/** A visitor's box is the page's visitor area: the street wall's stretch the tool offers (VISITOR_AREA), the frame inside it. */
export function inVisitorArea({ x, y, w, h }: Spot): boolean {
  const a = VISITOR_AREA;
  return (
    x - w / 2 >= a.x0 - EDGE &&
    x + w / 2 <= a.x1 + EDGE &&
    y >= VISITOR_Y_MIN &&
    y + h / 2 <= a.y1 + EDGE
  );
}

/** A spot as the wall takes it, or null when a number is wrong. A visitor's is the street's visitor area; Tom's is anywhere on the wall he names. */
export function readSpot(raw: unknown, admin = false, wall: Wall = "street"): Spot | null {
  const spot = raw as Record<string, unknown> | undefined;
  if (
    !spot ||
    !num(spot.x, -200, 200) ||
    !num(spot.y, -50, 50) ||
    (admin && (!num(spot.w, 0.2, 6) || !num(spot.h, 0.2, 4))) ||
    !num(spot.turn, -45, 45)
  )
    return null;
  const { x, y, w, h, turn } = spot as Spot;
  const made: Spot = admin ? { x, y, w, h, turn } : { x, y, ...VISITOR_FRAME, turn };
  return (admin ? onWall(wall, made) : wall === "street" && inVisitorArea(made)) ? made : null;
}

/** A wall's name as sent: missing is the street's, anything but the two names is wrong (null). */
export function readWall(raw: unknown): Wall | null {
  if (raw === undefined) return "street";
  return raw === "street" || raw === "workshop" ? raw : null;
}

/** A sent tag as it is stored, or the reason it isn't. */
export function readTag(body: Record<string, unknown>, admin = false): NewTag | { error: string } {
  const name =
    typeof body.name === "string" ? body.name.replace(/[\p{Cc}\p{Cf}]/gu, "").trim() : "";
  if (name.length > TAG_LIMITS.name) return { error: "name" };
  const wall = readWall(body.wall);
  if (!wall) return { error: "wall" };
  const spot = readSpot(body.spot, admin, wall);
  if (!spot) return { error: "spot" };
  const strokes = readStrokes(body.strokes);
  if (!strokes) return { error: "strokes" };
  return { name, strokes, wall, ...spot };
}

function address(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (forwarded?.split(",")[0] || request.headers.get("x-real-ip") || "unknown").trim();
}

const spotOf = ({ x, y, w, h, turn }: Spot): Spot => ({ x, y, w, h, turn });

export function handlers(deps: () => Deps | null) {
  async function GET(request: Request): Promise<Response> {
    const d = deps();
    if (!d) return json({ error: "not-set-up" }, 503);
    const url = new URL(request.url);
    const review = url.searchParams.get("review");
    if (review !== null)
      return reviewPage(d, review, url.searchParams.get("sig"), url.searchParams.get("do"));
    const down = url.searchParams.get("takedown");
    if (down !== null) return downPage(d, down, url.searchParams.get("sig"));
    // Tom's cookie: every tag with its status. Anyone else gets the public answer below, as if the question was never asked.
    if (url.searchParams.has("admin") && isAdmin(request, d.adminKey)) {
      await d.db.sweep();
      const all = (await d.db.everything(LIST_MOST)).map(
        ({ id, created_at, name, strokes, status, wall, device, ...spot }) => ({
          id,
          own: !!device?.startsWith("tom:"), // Tom's own tag: nothing to block, so the page shows no Remove and block
          created_at,
          name,
          strokes,
          status,
          wall: wallOf({ wall }),
          ...spotOf(spot),
        }),
      );
      return Response.json(
        { admin: true, tags: all, held: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const ids = url.searchParams.get("ids");
    if (ids !== null) {
      const list = ids
        .split(",")
        .filter((id) => UUID.test(id))
        .slice(0, 5);
      return Response.json(
        { tags: list.length ? await d.db.statuses(list) : [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    // Only these fields leave the server: never the device or the address hash. Held spots carry no tag.
    const tags = [
      ...(await d.db.up(LIST_MOST, "street")),
      ...(await d.db.up(SHOP_MOST, "workshop")),
    ]
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map(({ id, created_at, name, strokes, wall, ...spot }) => ({
        id,
        created_at,
        name,
        strokes,
        wall: wallOf({ wall }), // a row from before the column is the street's
        ...spotOf(spot),
      }));
    // the spots the page keeps clear are the street's visitor area: a tag on the workshop wall holds none of it
    const held = (await d.db.held()).filter((s) => wallOf(s) === "street").map(spotOf);
    // every tag's spot, waiting or approved, as [x, y, w, h] in centimetres' precision: the page offers no spot the store would refuse,
    // also when there are more approved tags than the list above carries (about 25 bytes a tag)
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const taken = (await d.db.taken())
      .filter((s) => wallOf(s) === "street")
      .map((s) => [r2(s.x), r2(s.y), r2(s.w), r2(s.h)]);
    return Response.json(
      { tags, held, taken },
      {
        headers: {
          // an address with ?admin= from someone without the cookie is never kept by a shared cache
          "Cache-Control": url.searchParams.has("admin")
            ? "private, no-store"
            : "public, s-maxage=30, stale-while-revalidate=300",
        },
      },
    );
  }

  async function POST(request: Request): Promise<Response> {
    try {
      return await post(request);
    } catch (e) {
      // e.g. the table still has the old NOT NULL columns (tools/tags/schema.sql step 1 not run): say so in the log, not just a bare 500
      const err = e as { code?: string; message?: string };
      console.error("tags: store failed", err.code, err.message);
      return json({ error: "store" }, 500);
    }
  }

  async function post(request: Request): Promise<Response> {
    const d = deps();
    if (!d) return json({ error: "not-set-up" }, 503);
    const url = new URL(request.url);
    if (url.searchParams.has("admin")) return adminDo(d, request);
    const down = url.searchParams.get("takedown");
    if (down !== null) return downDo(d, down, url.searchParams.get("sig"));
    const review = url.searchParams.get("review");
    if (review !== null)
      return reviewDo(d, review, url.searchParams.get("sig"), url.searchParams.get("do"));
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "bad-request" }, 400);
    }
    if (!body || typeof body !== "object") return json({ error: "bad-request" }, 400);
    const device = typeof body.device === "string" ? body.device : "";
    if (!/^[\w-]{16,64}$/.test(device)) return json({ error: "device" }, 400);
    if (body.do === "takedown") {
      // the visitor's own tag, by the device id the page keeps; the same answer for a tag that isn't there and one that isn't theirs
      const id = typeof body.id === "string" ? body.id : "";
      if (!UUID.test(id) || !(await d.db.takeDown(id, device)))
        return json({ error: "not-found" }, 404);
      console.log("tags: taken down by its visitor", id);
      return json({ ok: true });
    }
    const tag = readTag(body);
    if ("error" in tag) return json(tag, 400);
    await d.db.sweep();
    const ipHash = sha(d.secret + address(request));
    const until = await d.db.blocked(device, ipHash);
    if (until) return json({ error: "blocked", until }, 429); // the page keeps the time and sends again after it
    if (d.human && !(await d.human())) return json({ error: "robot" }, 403);
    if ((await d.db.byDevice(device)) > 0) return json({ error: "one-tag" }, 409);
    if ((await d.db.byAddress(ipHash)) >= PER_ADDRESS) return json({ error: "too-many" }, 429);
    if ((await d.db.waiting()) >= MOST_WAITING) return json({ error: "wall-busy" }, 503);
    // the spot check is the store's own, in the same step as the insert: checked here first, two sends at once both passed it
    const id = await d.db.insert({ ...tag, device, ip_hash: ipHash });
    if (id === "one-tag" || id === "spot-taken") return json({ error: id }, 409);
    const link = `${url.origin}/api/tags?review=${id}&sig=${sign(d.secret, id)}`;
    const who = tag.name || "someone without a name";
    const sent = await d.mail(
      `New tag on the wall from ${who}`,
      `${who} left a tag.\n\nLook at it and approve or remove it:\n${link}\n\n` +
        `Open it on the wall: ${url.origin}${WALL_PATH}?tag=${id}\n`,
    );
    if (!sent) {
      await d.db.drop(id);
      await d.db.refund(ipHash);
      return json({ error: "mail-service" }, 502);
    }
    // the link that takes this tag down later: shown once, in the page's "sent" state
    return json({ id, takedown: `/api/tags?takedown=${id}&sig=${signDown(d.secret, id)}` });
  }

  return { GET, POST };
}

/** The new size keeps the frame's shape (16 by 9), so a tag is never squashed. */
const SHAPE = 2.4 / 1.35;
const shapeOk = (s: Spot) => Math.abs(s.w / s.h - SHAPE) < 0.03;

/** Tom's actions. Cookie first (anyone else gets the same answer as for an address that isn't here), then the page the call came from. */
async function adminDo(d: Deps, request: Request): Promise<Response> {
  if (!usable(d.adminKey) || !isAdmin(request, d.adminKey))
    return json({ error: "not-found" }, 404);
  if (!fromOurPage(request)) return json({ error: "origin" }, 403);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "bad-request" }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "bad-request" }, 400);
  const what = body.do;
  if (what === "create") {
    const tag = readTag(body, true);
    if ("error" in tag) return json(tag, 400);
    if (!shapeOk(tag)) return json({ error: "spot" }, 400);
    // Undo after Remove puts the same row back: the id, the time, the device and the status it had (what Remove answered with)
    const back = body.restore as Record<string, unknown> | undefined;
    let row: { id?: string; created_at?: string; device: string; status: Status } = {
      device: "tom:" + randomUUID(),
      status: "up",
    };
    if (back !== undefined) {
      const at = typeof back.created_at === "string" ? Date.parse(back.created_at) : NaN;
      if (
        typeof back.id !== "string" ||
        !UUID.test(back.id) ||
        !Number.isFinite(at) ||
        typeof back.device !== "string" ||
        !/^[\w:-]{16,64}$/.test(back.device) ||
        (back.status !== "up" && back.status !== "waiting")
      )
        return json({ error: "restore" }, 400);
      row = {
        id: back.id,
        created_at: new Date(at).toISOString(),
        device: back.device,
        status: back.status,
      };
    }
    let id: string;
    try {
      id = await d.db.insertUp({ ...tag, ...row });
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return json({ error: "taken" }, 409); // the id or the device is in use again
      throw e;
    }
    console.log("admin: create", id, row.status, back ? "restored" : "");
    return json({ id });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!UUID.test(id)) return json({ error: "id" }, 400);
  if (what !== "approve" && what !== "remove" && what !== "block" && what !== "update")
    return json({ error: "do" }, 400);
  const was = await d.db.full(id);
  if (!was) return json({ error: "gone" }, 404);
  if (what === "approve") await d.db.approve(id);
  else if (what === "remove") {
    await d.db.drop(id);
    console.log("admin: remove", id);
    // what Undo needs to put the same row back (only Tom's browser gets it)
    return json({
      ok: true,
      row: { id, created_at: was.created_at, device: was.device, status: was.status },
    });
  } else if (what === "block") {
    // Remove, and the device and the address may not send a tag for BLOCK_DAYS. Final on purpose: no row comes back, so there is no Undo.
    await blockOf(d, id, was);
    console.log("admin: block", id);
    return json({ ok: true });
  } else {
    const spot = readSpot(body.spot, true, wallOf(was)); // a tag stays on its wall: only its place on it changes
    if (!spot || !shapeOk(spot)) return json({ error: "spot" }, 400);
    await d.db.update(id, spot);
  }
  console.log("admin:", what, id);
  return json({ ok: true });
}

/**
 * Deletes a tag and blocks its device and address in one step. Tom's own tags (device "tom:...", no address) have nothing to block.
 * An approved tag has no address any more (the store clears ip_hash on Approve, for privacy), so it blocks the device only.
 */
async function blockOf(d: Deps, id: string, was: { device: string; ip_hash?: string | null }) {
  const entries: { kind: "device" | "address"; value: string }[] = [];
  if (!was.device.startsWith("tom:")) entries.push({ kind: "device", value: was.device });
  if (was.ip_hash) entries.push({ kind: "address", value: was.ip_hash });
  if (entries.length) await d.db.dropAndBlock(id, entries, BLOCK_DAYS);
  else await d.db.drop(id);
}

/** The words asked before Remove and block, on every surface that offers it (the pitch's dialog says the same). */
const BLOCK_ASK = {
  title: "Remove and block this tag?",
  line: `The tag is deleted and this device and address can't send a tag for ${BLOCK_DAYS} days.`,
};
/** A page that asks first (signum L4): a question, one line, Cancel and the destructive button; Cancel is no default. */
function askPage(title: string, line: string, cancel: string, post: string, go: string): Response {
  return page(
    title,
    `<h1>${esc(title)}</h1><p>${esc(line)}</p><a class="btn" href="${cancel}">Cancel</a>` +
      `<form method="post" action="${post}"><button class="bad">${esc(go)}</button></form>`,
  );
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** The site's one token file, put on the review page as is; the page's own rules only use its values.
 * vercel.json ships the file with this function. */
let tokens: string | undefined;
const tokenCss = () =>
  (tokens ??= readFileSync(join(process.cwd(), "src/design/tokens.css"), "utf8"));

/** The review page's look, built only from tokens.css. */
export const REVIEW_CSS =
  "body{font:var(--look-reading)/1.5 sans-serif;margin:0 auto;max-width:var(--look-form);" +
  "padding:var(--s3) var(--gutter);background:var(--look-ground);color:var(--look-text)}" +
  "h1{margin:0 0 var(--s1)}.quiet{color:var(--look-quiet)}" +
  "canvas{display:block;width:100%;margin-top:var(--s2);background:var(--wall-bone)}form{display:inline}" +
  "button,a.btn{font:inherit;min-height:var(--tap);padding:0 var(--s3);margin:var(--s2) var(--s1) 0 0;cursor:pointer;" +
  "background:none;color:var(--look-text);border:thin solid var(--look-rule)}" +
  "a.btn{display:inline-flex;align-items:center;text-decoration:none;box-sizing:border-box}" +
  ".bad{border-color:var(--look-form-error);color:var(--look-form-error)}" +
  ".ok{background:var(--look-spray);border-color:var(--look-spray);color:var(--look-dark)}";

function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<meta name="robots" content="noindex"><title>${esc(title)}</title>` +
      `<style>${tokenCss()}</style><style>${REVIEW_CSS}</style><body class="lk">${body}</body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

const gone = () => page("Not found", "<p>This tag is gone.</p>", 404);
const badLink = () => page("Not found", "<p>This link doesn't open anything.</p>", 404);

async function reviewPage(
  d: Deps,
  id: string,
  sig: string | null,
  what: string | null = null,
): Promise<Response> {
  if (!signed(d.secret, id, sig)) return badLink();
  const tag = await d.db.get(id);
  if (!tag) return gone();
  if (what === "block")
    return askPage(
      BLOCK_ASK.title,
      BLOCK_ASK.line,
      `/api/tags?review=${id}&amp;sig=${esc(sig!)}`,
      `/api/tags?review=${id}&amp;sig=${esc(sig!)}&amp;do=block`,
      "Remove and block",
    );
  const action = (what: string, label: string, cls: string) =>
    `<form method="post" action="/api/tags?review=${id}&amp;sig=${esc(sig!)}&amp;do=${what}"><button class="${cls}">${label}</button></form>`;
  const now = tag.status === "up" ? "On the wall" : "Waiting for you";
  const draw = JSON.stringify(tag.strokes).replace(/</g, "\\u003c");
  // A plain picture of the tag for the mail's reader: every stroke in its own colour as a line, its drips as short lines.
  // The widths are each tool's mark radius in tag pixels (the pitch's tools); pressure, mist and wetness are left out.
  const script =
    `(()=>{const t=${draw}.filter(s=>s&&s.pts),c=document.querySelector("canvas"),g=c.getContext("2d"),R={skinny:5,fat:16,mop:9,chisel:11,pen:2};` +
    `let a=1/0,b=1/0,e=-1/0,f=-1/0;const at=(x,y)=>{a=Math.min(a,x);b=Math.min(b,y);e=Math.max(e,x);f=Math.max(f,y)};` +
    `for(const s of t){for(let i=0;i<s.pts.length;i+=4)at(s.pts[i],s.pts[i+1]);for(const d of s.dr||[])at(s.pts[d[0]]+d[2],s.pts[d[0]+1]+d[1]*.32)}` +
    `const k=Math.min((c.width-80)/Math.max(e-a,1),(c.height-80)/Math.max(f-b,1)),ox=(c.width-(e-a)*k)/2-a*k,oy=(c.height-(f-b)*k)/2-b*k;` +
    `g.lineCap=g.lineJoin="round";for(const s of t){const r=R[s.tool]||5,p=s.pts;g.strokeStyle=g.fillStyle=s.col;g.lineWidth=Math.max(2,r*k*1.4);g.beginPath();` +
    `g.moveTo(ox+p[0]*k,oy+p[1]*k);for(let i=4;i<p.length;i+=4)g.lineTo(ox+p[i]*k,oy+p[i+1]*k);if(p.length==4)g.lineTo(ox+p[0]*k+.1,oy+p[1]*k);g.stroke();` +
    `g.lineWidth=Math.max(1.5,r*k*.5);for(const d of s.dr||[]){const x=ox+(p[d[0]]+d[2])*k,y=oy+p[d[0]+1]*k;g.beginPath();g.moveTo(x,y);g.lineTo(x,y+d[1]*.32*k);g.stroke()}}})()`;
  return page(
    `Tag from ${tag.name || "no name"}`,
    `<h1>${esc(tag.name || "No name")}</h1><p class="quiet">${now} · sent ${esc(new Date(tag.created_at).toUTCString())}</p>` +
      `<canvas width="1200" height="600"></canvas>` +
      (tag.status === "waiting" ? action("approve", "Approve", "ok") : "") +
      action("remove", "Remove", "") +
      // a GET form: it opens the question first (a form's action query is dropped by a GET, so the fields are hidden inputs)
      `<a class="btn" href="/api/tags?review=${id}&amp;sig=${esc(sig!)}&amp;do=block">Remove and block</a>` + // a link to the ask page (forms here are post only, tools/showcase/forms.test.mjs)
      `<script>${script}</script>`,
  );
}

async function downPage(d: Deps, id: string, sig: string | null): Promise<Response> {
  if (!signedDown(d.secret, id, sig)) return badLink();
  const tag = await d.db.get(id);
  if (!tag) return gone();
  return askPage(
    "Delete your tag?",
    "It comes off the wall and can't be put back.",
    "/",
    `/api/tags?takedown=${id}&amp;sig=${esc(sig!)}`,
    "Delete tag",
  );
}

async function downDo(d: Deps, id: string, sig: string | null): Promise<Response> {
  if (!signedDown(d.secret, id, sig)) return badLink();
  const tag = await d.db.full(id);
  if (!tag || tag.device.startsWith("tom:")) return gone();
  await d.db.drop(id);
  return page("Tag deleted", "<p>Your tag is deleted. You can tag again.</p>");
}

async function reviewDo(
  d: Deps,
  id: string,
  sig: string | null,
  what: string | null,
): Promise<Response> {
  if (!signed(d.secret, id, sig)) return badLink();
  if (what !== "approve" && what !== "remove" && what !== "block")
    return page("Not found", "<p>Nothing to do.</p>", 400);
  const was = await d.db.full(id);
  if (!was) return gone();
  if (what === "approve") {
    await d.db.approve(id);
    return page("Approved", "<p>Approved. Everyone sees it on the wall from their next visit.</p>");
  }
  if (what === "block") {
    await blockOf(d, id, was);
    return page(
      "Removed and blocked",
      `<p>Removed. This device and address can't send a tag for ${BLOCK_DAYS} days.</p>`,
    );
  }
  await d.db.drop(id);
  return page("Removed", "<p>Removed. The spot is free again.</p>");
}

/**
 * The tag store on Postgres, through Neon's query function. On its own so the real statements can run against a
 * Postgres on this PC (src/tags/tags.db.test.ts, `mise run tags:db`), with the same driver and the same text.
 */
export function store(sql: NeonQueryFunction<false, false>): Deps["db"] {
  const COLS = "id, created_at, name, strokes, wall, x, y, w, h, turn";
  return {
    async byDevice(device) {
      const r = await sql`select count(*)::int as n from tags where device = ${device}`;
      return r[0]!.n as number;
    },
    async byAddress(ipHash) {
      const r =
        await sql`select count(*)::int as n from sends where ip_hash = ${ipHash} and at > now() - interval '1 day'`;
      return r[0]!.n as number;
    },
    async waiting() {
      const r = await sql`select count(*)::int as n from tags where status = 'waiting'`;
      return r[0]!.n as number;
    },
    async held() {
      const r = await sql`select x, y, w, h, turn, wall from tags where status = 'waiting'`;
      return r as Placed[];
    },
    async taken() {
      const r = await sql`select x, y, w, h, turn, wall from tags`;
      return r as Placed[];
    },
    async insert(t) {
      // The address count lives in its own table, so a removed tag still counts for the day; rows older than
      // a day are cleared on every send.
      let r;
      try {
        // One transaction: the lock makes the sends take turns, so the "no tag overlaps this spot" test and the insert are one step
        // (without it two sends at once would each not see the other's row). The address is counted only for a tag that got in.
        // The box test is api overlaps() with a millimetre of slack: the columns are real, so two tags exactly side by side must not read as overlapping.
        [, , r] = await sql.transaction([
          sql`select pg_advisory_xact_lock(${TAGS_LOCK}::bigint)`,
          sql`delete from sends where at < now() - interval '1 day'`,
          sql`with t as (
              insert into tags (name, strokes, wall, x, y, w, h, turn, device, ip_hash)
              select ${t.name}::text, ${JSON.stringify(t.strokes)}::jsonb, ${t.wall}::text, ${t.x}::real, ${t.y}::real, ${t.w}::real, ${t.h}::real, ${t.turn}::real, ${t.device}::text, ${t.ip_hash}::text
              where not exists (
                select 1 from tags o
                where o.wall = ${t.wall}::text and abs(o.x - ${t.x}::real) < (o.w + ${t.w}::real) / 2 - 0.001 and abs(o.y - ${t.y}::real) < (o.h + ${t.h}::real) / 2 - 0.001)
              returning id),
            s as (insert into sends (ip_hash) select ${t.ip_hash}::text from t)
            select id from t`,
        ]);
      } catch (e) {
        if ((e as { code?: string }).code === "23505") return "one-tag"; // tags_one_per_device
        throw e;
      }
      return r && r[0] ? (r[0].id as string) : "spot-taken";
    },
    async sweep() {
      const tags =
        await sql`delete from tags where status = 'waiting' and created_at < now() - ${WAITING_DAYS} * interval '1 day' returning id`;
      const sends = await sql`delete from sends where at < now() - interval '1 day' returning at`;
      const blocks = await sql`delete from blocks where until < now() returning until`;
      return { tags: tags.length, sends: sends.length, blocks: blocks.length };
    },
    async takeDown(id, device) {
      const r =
        await sql`delete from tags where id = ${id} and device = ${device} and device not like 'tom:%' returning id`;
      return r.length > 0;
    },
    async refund(ipHash) {
      await sql`delete from sends where ctid = (select ctid from sends where ip_hash = ${ipHash} order by at desc limit 1)`;
    },
    async drop(id) {
      await sql`delete from tags where id = ${id}`;
    },
    async blocked(device, ipHash) {
      const r =
        await sql`select max(until) as until from blocks where until > now() and ((kind = 'device' and value = ${device}) or (kind = 'address' and value = ${ipHash}))`;
      const u = r[0]?.until;
      return u ? new Date(u as string | Date).toISOString() : null;
    },
    async dropAndBlock(id, entries, days) {
      // one transaction, the blocks first: if it fails halfway nothing is deleted, so the sender is never left free
      await sql.transaction([
        ...entries.map(
          (
            e,
          ) => sql`insert into blocks (kind, value, until) values (${e.kind}, ${e.value}, now() + ${days} * interval '1 day')
            on conflict (kind, value) do update set until = excluded.until`,
        ),
        sql`delete from tags where id = ${id}`,
      ]);
    },
    async block(entries, days) {
      for (const e of entries)
        await sql`insert into blocks (kind, value, until) values (${e.kind}, ${e.value}, now() + ${days} * interval '1 day')
          on conflict (kind, value) do update set until = excluded.until`;
    },
    async get(id) {
      const r = await sql.query(`select ${COLS}, status from tags where id = $1`, [id]);
      return (r[0] as (Tag & { status: Status }) | undefined) ?? null;
    },
    async approve(id) {
      // the scrambled address is only for the day's limit and for blocking a tag nobody has approved: once Tom approves, it is cleared (privacy)
      await sql`update tags set status = 'up', ip_hash = null where id = ${id}`;
    },
    async everything(most) {
      const r = await sql.query(
        `select ${COLS}, status, device from tags where status = 'waiting' or id in (select id from tags where status = 'up' order by created_at desc limit $1) order by created_at`,
        [most],
      );
      return r as (Tag & { status: Status })[];
    },
    async update(id, s) {
      await sql`update tags set x = ${s.x}, y = ${s.y}, w = ${s.w}, h = ${s.h}, turn = ${s.turn} where id = ${id}`;
    },
    async insertUp(t) {
      const r =
        await sql`insert into tags (id, created_at, name, strokes, wall, x, y, w, h, turn, device, status)
        values (coalesce(${t.id ?? null}::uuid, gen_random_uuid()), coalesce(${t.created_at ?? null}::timestamptz, now()), ${t.name}, ${JSON.stringify(t.strokes)}::jsonb, ${t.wall}::text, ${t.x}, ${t.y}, ${t.w}, ${t.h}, ${t.turn}, ${t.device}, ${t.status})
        returning id`;
      return r[0]!.id as string;
    },
    async full(id) {
      const r = await sql.query(`select ${COLS}, status, device, ip_hash from tags where id = $1`, [
        id,
      ]);
      return (r[0] as (Tag & { status: Status; device: string }) | undefined) ?? null;
    },
    async up(most, wall) {
      const r = await sql.query(
        `select * from (select ${COLS} from tags where status = 'up' and wall = $2 order by created_at desc limit $1) t order by created_at`,
        [most, wall],
      );
      return r as Tag[];
    },
    async statuses(ids) {
      const r = await sql`select id, status from tags where id = any(${ids}::uuid[])`;
      return r as { id: string; status: Status }[];
    },
  };
}

function liveDeps(): Deps | null {
  const url = dbUrl(),
    secret = process.env.TAG_SECRET;
  const key = process.env.RESEND_API_KEY,
    to = process.env.CONTACT_TO;
  if (!url || !secret || secret.length < 32 || !key || !to) return null;
  return {
    secret,
    adminKey: process.env.ADMIN_KEY ?? null,
    db: store(neon(url)),
    async mail(subject, text) {
      try {
        const sent = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.CONTACT_FROM || "tlxq <onboarding@resend.dev>",
            to: [to],
            subject,
            text,
          }),
        });
        return sent.ok;
      } catch {
        return false;
      }
    },
  };
}

/** BotID's verdict. When the check itself fails (BotID down), the tag goes on: the per-address limit and Tom's
 * approval still hold, and a visitor isn't refused for Vercel's fault. */
async function human(): Promise<boolean> {
  try {
    return !(await checkBotId()).isBot;
  } catch (e) {
    console.error("botid: check failed", (e as Error).message);
    return true;
  }
}

const live = handlers(() => {
  const d = liveDeps();
  return d && { ...d, human };
});
export function GET(request: Request) {
  return live.GET(request);
}
export function POST(request: Request) {
  return live.POST(request);
}
