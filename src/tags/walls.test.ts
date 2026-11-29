// The walls (Tom 11-29): Tom tags every wall, a visitor only the street's visitor area. Rules in api/tags.ts (WALL_BOUNDS, DOORS, VISITOR_AREA).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readParts } from "../../tools/pitch/paint-parts.mjs";
import {
  DOORS,
  handlers,
  LIST_MOST,
  SHOP_MOST,
  overlaps,
  VISITOR_AREA,
  WALL_BOUNDS,
  WALL_GROUND,
  wallOf,
} from "../../api/tags.ts";
import { ADMIN_COOKIE, adminToken } from "./admin.ts";
import { memoryDeps } from "./memory.ts";

const SECRET = "x".repeat(40);
const KEY = "test-admin-key-0123456789abcdef";
const SITE = "https://ttdevs.com";
const COOKIE = `${ADMIN_COOKIE}=${adminToken(KEY)}`;

function world() {
  const { rows, deps } = memoryDeps(SECRET, async () => true, KEY);
  return { rows, deps, api: handlers(() => deps) };
}
type Api = ReturnType<typeof handlers>;

const stroke = {
  tool: "fat",
  col: "#e8452c",
  seed: 1,
  pts: [0, 0, 0, 0.5, 10, 20, 16, 0.5],
  dr: [],
};
const spot = (x: number, y: number, extra: Record<string, number> = {}) => ({
  x,
  y,
  w: 2.4,
  h: 1.35,
  turn: 0,
  ...extra,
});
const req = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(SITE + path, {
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "x-forwarded-for": "2.2.2.2", "Content-Type": "application/json", ...headers },
  });
/** A call from Tom's own page: cookie, custom header, the site as origin. */
const tom = (body: unknown) =>
  req("/api/tags?admin=1", body, { cookie: COOKIE, "x-admin": "1", origin: SITE });
const create = (api: Api, wall: unknown, x: number, y: number, extra: object = {}) =>
  api.POST(tom({ do: "create", name: "Tom", wall, spot: spot(x, y), strokes: [stroke], ...extra }));
const visitor = (api: Api, n: number, wall: unknown, x: number, y = 3) =>
  api.POST(
    req("/api/tags", {
      name: "V",
      device: "device-" + String(n).padStart(16, "0"),
      spot: spot(x, y),
      wall,
      strokes: [stroke],
    }),
  );
type Listed = { tags: { id: string; wall: string }[]; held: unknown[]; taken: number[][] };
const listed = async (api: Api) => (await (await api.GET(req("/api/tags"))).json()) as Listed;

test("a visitor tags only the street wall's visitor area", async () => {
  const { api, rows } = world();
  const area = VISITOR_AREA;
  const [left, right] = [area.x0 + 1.2, area.x1 - 1.2]; // the frame's middle at its two extremes
  assert.equal((await visitor(api, 1, undefined, left)).status, 200, "no wall means the street");
  assert.equal((await visitor(api, 2, "street", right)).status, 200);
  assert.deepEqual(
    rows.map((r) => r.wall),
    ["street", "street"],
    "stored as the street's",
  );
  const refused = async (n: number, wall: unknown, x: number, y = 3) => {
    const r = await visitor(api, n, wall, x, y);
    return [r.status, ((await r.json()) as { error: string }).error];
  };
  assert.deepEqual(await refused(3, "workshop", -8), [400, "spot"], "the workshop wall is Tom's");
  assert.deepEqual(await refused(4, "attic", -8), [400, "wall"]);
  assert.deepEqual(await refused(5, 1, -8), [400, "wall"]);
  assert.deepEqual(await refused(6, "street", left - 0.1), [400, "spot"], "left of the area");
  assert.deepEqual(await refused(7, "street", right + 0.1), [400, "spot"], "right of the area");
  assert.deepEqual(await refused(8, "street", 40), [400, "spot"], "far along the wall");
  assert.deepEqual(await refused(9, "street", -8, area.y1), [400, "spot"], "above the area");
  assert.equal(rows.length, 2, "nothing refused was stored");
});

test("Tom tags the workshop wall and every part of the street wall", async () => {
  const { api, rows } = world();
  const make = async (wall: string, x: number, y: number) => (await create(api, wall, x, y)).status;
  const s = WALL_BOUNDS.street,
    w = WALL_BOUNDS.workshop;
  // the workshop's back wall, floor to ceiling, end to end
  assert.equal(await make("workshop", 50, -3.5), 200);
  assert.equal(await make("workshop", w.x0 + 1.2, w.y0 + 0.675), 200, "its left foot");
  assert.equal(await make("workshop", w.x1 - 1.2, w.y1 - 0.675), 200, "its right top");
  assert.equal(await make("workshop", w.x0 + 1, -3.5), 400, "through the left end");
  assert.equal(await make("workshop", w.x1 - 1, -3.5), 400, "through the right end");
  assert.equal(await make("workshop", 50, w.y1), 400, "through the ceiling");
  assert.equal(await make("workshop", 50, w.y0), 400, "through the floor");
  assert.equal(await make("workshop", 10, -3.5), 400, "the street's stretch is not the room's");
  // the street wall from the start to the end wall
  assert.equal(await make("street", s.x0 + 1.2, 3), 200, "the start");
  assert.equal(await make("street", s.x1 - 1.2, 0), 200, "the end wall");
  assert.equal(await make("street", s.x0 + 1, 3), 400, "before the start");
  assert.equal(await make("street", s.x1 - 1, 0), 400, "past the end wall");
  assert.equal(await make("street", 30, 6.5), 200, "high on the first wall");
  assert.equal(await make("street", 90, 6.5), 400, "the last wall is lower");
  assert.equal(await make("street", 90, 2), 200);
  assert.equal(await make("street", 3, 7.8), 400, "over the top");
  assert.equal(await make("moon", 0, 0), 400);
  assert.equal(rows.length, 7);
  assert.deepEqual(
    rows.map((r) => r.wall),
    ["workshop", "workshop", "workshop", "street", "street", "street", "street"],
  );
});

test("the street wall has no surface where the workshop's doors are", async () => {
  const { api } = world();
  const make = async (x: number, y: number) => (await create(api, "street", x, y)).status;
  const low = DOORS.top - 0.8; // a frame standing in the doorway
  for (const [a, b] of DOORS.x) {
    assert.equal(await make((a + b) / 2, low), 400, "in the door");
    assert.equal(await make(a - 1.25, low), 200, "beside it");
    assert.equal(await make(b + 1.25, low), 200, "beside it, the other side");
    assert.equal(await make((a + b) / 2, DOORS.top + 0.7), 200, "over it, on the lintel");
    assert.equal(await make(a - 0.3, low), 400, "overlapping the door's edge");
  }
});

test("a tag on the workshop wall holds no spot of the street's", async () => {
  const { api } = world();
  const a = spot(50, -3.5);
  assert.equal(overlaps({ ...a, wall: "street" }, { ...a, wall: "workshop" }), false);
  assert.equal(overlaps({ ...a, wall: "workshop" }, { ...a, wall: "workshop" }), true);
  assert.equal(overlaps(a, { ...a, wall: "street" }), true, "no wall: the street's");
  assert.equal((await create(api, "workshop", 50, -3.5)).status, 200);
  const seen = await listed(api);
  assert.equal(seen.tags.length, 1);
  assert.equal(seen.tags[0]!.wall, "workshop", "listed with its wall, so the page hangs it right");
  assert.deepEqual(seen.taken, [], "but it takes no spot on the street");
  assert.deepEqual(seen.held, []);
  assert.equal((await visitor(api, 1, "street", -8)).status, 200);
  assert.equal((await visitor(api, 2, "street", -8)).status, 409, "the street's own spot holds");
  assert.equal((await listed(api)).taken.length, 1);
});

test("rows from before the wall column read as the street's", async () => {
  const { api, rows } = world();
  assert.equal((await create(api, "street", -10, 3)).status, 200);
  assert.equal((await create(api, "workshop", 50, -3.5)).status, 200);
  delete (rows[0] as { wall?: string }).wall; // as the store gives an old row
  assert.equal(wallOf(rows[0]!), "street");
  const seen = await listed(api);
  assert.deepEqual(
    seen.tags.map((t) => t.wall),
    ["street", "workshop"],
  );
  assert.equal(seen.taken.length, 1, "the old row still holds its street spot");
  const all = (await (
    await api.GET(req("/api/tags?admin=1", undefined, { cookie: COOKIE }))
  ).json()) as Listed;
  assert.deepEqual(
    all.tags.map((t) => t.wall),
    ["street", "workshop"],
  );
  // and Tom moves it as a street tag: far along the wall is fine
  const move = async (x: number) =>
    (await api.POST(tom({ do: "update", id: rows[0]!.id, spot: spot(x, 2) }))).status;
  assert.equal(await move(90), 200);
  assert.equal(await move(-30), 400, "before the wall's start");
});

test("a tag stays on its wall when Tom moves it, and is held to that wall's edges", async () => {
  const { api, rows } = world();
  const { id } = (await (await create(api, "workshop", 50, -3.5)).json()) as { id: string };
  const upd = async (s: object) => (await api.POST(tom({ do: "update", id, spot: s }))).status;
  assert.equal(await upd(spot(60, -3, { w: 3.2, h: 1.8, turn: 8 })), 200);
  assert.equal(rows[0]!.wall, "workshop", "a move doesn't change the wall");
  assert.equal(await upd(spot(80, -3)), 400, "off the workshop wall's end");
  assert.equal(await upd(spot(50, 2)), 400, "above the room");
  assert.equal(rows[0]!.x, 60);
  // Undo after Remove puts a workshop tag back on the workshop wall
  const gone = (await (await api.POST(tom({ do: "remove", id }))).json()) as {
    row: Record<string, string>;
  };
  const back = await create(api, "workshop", 50, -3.5, { restore: gone.row });
  assert.equal(back.status, 200);
  assert.equal(rows[0]!.wall, "workshop");
});

test("the wall numbers are the pitch's own", () => {
  const pitch = readParts(fileURLToPath(new URL("../../pitch/paint", import.meta.url))).js;
  const num = (re: RegExp) => Number(pitch.match(re)![1]);
  const [WW, WX, WH] = pitch
    .match(/WW = ([\d.]+), WX = ([\d.]+), WH = ([\d.]+), GROUND = (-?[\d.]+)/)!
    .slice(1, 4)
    .map(Number) as [number, number, number];
  const b = WALL_BOUNDS;
  assert.equal(WX - WW / 2, b.street.x0, "the street wall starts at its left end");
  assert.equal(WX + WW / 2, b.street.lowFrom, "and its first wall ends here");
  assert.equal(WALL_GROUND + WH, b.street.y1, "its top");
  assert.equal(num(/END_X = ([\d.]+)/), b.street.x1);
  assert.equal(num(/HX0 = ([\d.]+)/), b.workshop.x0);
  assert.equal(num(/CX1 = ([\d.]+)/), b.workshop.x1);
  assert.match(pitch, /WZ = -BD/, "the back wall stands at z = -BD");
  assert.equal(num(/BD = ([\d.]+)/), 9.5);
  assert.match(pitch, /DROP = 1\.8, G2 = GROUND - DROP, G3 = GROUND - 2 \* DROP/);
  const G3 = WALL_GROUND - 2 * 1.8;
  const near = (a: number, c: number, why: string) => assert.ok(Math.abs(a - c) < 1e-9, why);
  near(G3, b.workshop.y0, "the room's floor is the street's end level");
  near(G3 + num(/RH = ([\d.]+)/), b.workshop.y1, "its ceiling");
  near(G3 - 0.6, b.street.y0, "the last wall's foot");
  near(G3 + WH, b.street.lowTop, "its top");
  assert.match(pitch, /WALL_ADD\(XW0, XW1, G3 - \.6, XWT/);
  const doors = ["DOOR_A", "DOOR_B"].map((n) =>
    pitch
      .match(new RegExp(n + " = \\[([\\d., ]+)\\]"))![1]!
      .split(",")
      .map(Number),
  );
  assert.deepEqual(DOORS.x, doors);
  near(G3 + num(/DOOR_H = ([\d.]+)/), DOORS.top, "the doors' top");
  assert.equal(num(/AREA = \{ x0: VISITOR_WALL\.x0, x1: ([\d.]+)/), VISITOR_AREA.x1);
  assert.match(pitch, /AREA_END = WX - WW \/ 2 \+ \.5 /);
  near(VISITOR_AREA.x0, b.street.x0 + 0.5, "the visitor area at its widest");
  assert.match(pitch, /y1: WALL_TOP - 1 \}/);
  near(VISITOR_AREA.y1, WALL_GROUND + WH - 1, "and as high as the page's area");
});

test("Tom's workshop tags have their own count in the public answer, the street keeps its 60", async () => {
  const { api, deps } = world();
  const put = (i: number, wall: "street" | "workshop") =>
    deps.db.insertUp({
      name: "",
      strokes: [stroke] as never,
      wall,
      x: wall === "street" ? -19 + (i % 30) * 2.5 : 35.7 + (i % 12) * 2.5,
      y: 3,
      w: 2.4,
      h: 1.35,
      turn: 0,
      device: `tom:${wall}${String(i).padStart(12, "0")}`,
      status: "up",
    });
  for (let i = 0; i < 70; i++) await put(i, "street");
  for (let i = 0; i < 25; i++) await put(i, "workshop");
  const seen = await listed(api);
  const count = (w: string) => seen.tags.filter((t) => t.wall === w).length;
  assert.equal(count("street"), LIST_MOST, "the street's newest 60");
  assert.equal(count("workshop"), SHOP_MOST, "the workshop's newest 20");
});
