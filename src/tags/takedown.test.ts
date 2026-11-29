import { test } from "node:test";
import assert from "node:assert/strict";
import { handlers, sign, signDown, WAITING_DAYS } from "../../api/tags.ts";
import { ADMIN_COOKIE, adminToken } from "./admin.ts";
import { memoryDeps } from "./memory.ts";

const SECRET = "x".repeat(40);
const KEY = "test-admin-key-0123456789abcdef";
const SITE = "https://ttdevs.com";
const DAY = 86_400_000;

function world() {
  const { rows, sends, sendAt, deps } = memoryDeps(SECRET, async () => true, KEY);
  return { rows, sends, sendAt, api: handlers(() => deps) };
}
type Api = ReturnType<typeof handlers>;

const stroke = {
  tool: "fat",
  col: "#e8452c",
  seed: 1,
  pts: [0, 0, 0, 0.5, 10, 20, 16, 0.5],
  dr: [],
};
const spot = (x = -8) => ({ x, y: 3, w: 2.4, h: 1.35, turn: 0 });
const post = (body: unknown, ip = "5.5.5.5") =>
  new Request(SITE + "/api/tags", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
const sendFrom = async (api: Api, device: string, ip = "5.5.5.5", x = -8) => {
  const r = await api.POST(post({ name: "V", device, spot: spot(x), strokes: [stroke] }, ip));
  return { status: r.status, ...((await r.json()) as { id?: string; takedown?: string }) };
};
const tom = (body: unknown) =>
  new Request(SITE + "/api/tags?admin=1", {
    method: "POST",
    body: JSON.stringify(body),
    headers: {
      "x-forwarded-for": "9.9.9.9",
      cookie: `${ADMIN_COOKIE}=${adminToken(KEY)}`,
      "x-admin": "1",
      origin: SITE,
    },
  });

test("the visitor takes their own tag down with their device id, and may tag again", async () => {
  const { api, rows } = world();
  const sent = await sendFrom(api, "device-0000000000000t01");
  assert.equal(sent.status, 200);
  const r = await api.POST(
    post({ do: "takedown", id: sent.id, device: "device-0000000000000t01" }),
  );
  assert.equal(r.status, 200);
  assert.equal(rows.length, 0);
  assert.equal((await sendFrom(api, "device-0000000000000t01", "6.6.6.6")).status, 200);
});

test("a wrong device, a missing tag or a made-up id can't take a tag down", async () => {
  const { api, rows } = world();
  const sent = await sendFrom(api, "device-0000000000000t02");
  for (const body of [
    { do: "takedown", id: sent.id, device: "device-0000000000000zzz" },
    { do: "takedown", id: crypto.randomUUID(), device: "device-0000000000000t02" },
    { do: "takedown", id: "nope", device: "device-0000000000000t02" },
  ])
    assert.equal((await api.POST(post(body))).status, 404);
  assert.equal(rows.length, 1);
});

test("Tom's own tags can't be taken down this way", async () => {
  const { api, rows } = world();
  const made = await api.POST(
    tom({ do: "create", name: "Tom", spot: spot(-12), strokes: [stroke] }),
  );
  const { id } = (await made.json()) as { id: string };
  const device = rows[0]!.device;
  assert.ok(device.startsWith("tom:"));
  assert.equal((await api.POST(post({ do: "takedown", id, device }))).status, 400);
  assert.equal((await api.POST(post({ do: "takedown", id, device: "x".repeat(20) }))).status, 404);
  assert.equal(rows.length, 1);
  // nor with a take-down link, even a signed one
  const link = `${SITE}/api/tags?takedown=${id}&sig=${signDown(SECRET, id)}`;
  assert.equal((await api.POST(new Request(link, { method: "POST" }))).status, 404);
  assert.equal(rows.length, 1);
});

test("the take-down link: page, button, a bad signature, a review signature", async () => {
  const { api, rows } = world();
  const sent = await sendFrom(api, "device-0000000000000t03");
  const id = sent.id!;
  assert.equal(sent.takedown, `/api/tags?takedown=${id}&sig=${signDown(SECRET, id)}`);
  const at = (sig: string, method = "GET") =>
    api[method as "GET" | "POST"](
      new Request(`${SITE}/api/tags?takedown=${id}&sig=${sig}`, { method }),
    );
  assert.equal((await at("nope")).status, 404);
  assert.equal((await at(sign(SECRET, id))).status, 404, "a review signature opens nothing here");
  assert.equal((await at(sign(SECRET, id), "POST")).status, 404);
  assert.equal(rows.length, 1);
  const page = await at(signDown(SECRET, id));
  assert.equal(page.status, 200);
  const asked = await page.text();
  assert.match(asked, /Delete your tag\?/);
  assert.match(asked, /It comes off the wall and can&#39;t be put back\./);
  assert.match(asked, /<a class="btn" href="\/">Cancel<\/a>/);
  assert.match(asked, /<button class="bad">Delete tag<\/button>/);
  assert.equal(rows.length, 1, "opening the page removes nothing");
  const done = await at(signDown(SECRET, id), "POST");
  assert.equal(done.status, 200);
  assert.equal(rows.length, 0);
  // and the take-down signature does not open the review page
  const other = await sendFrom(api, "device-0000000000000t04", "6.6.6.6", -4);
  const rv = await api.GET(
    new Request(`${SITE}/api/tags?review=${other.id}&sig=${signDown(SECRET, other.id!)}`),
  );
  assert.equal(rv.status, 404);
});

test(`a waiting tag is deleted after ${WAITING_DAYS} days, on the next send; an approved one stays`, async () => {
  const { api, rows } = world();
  const a = await sendFrom(api, "device-0000000000000t05", "5.5.5.1", -8);
  const b = await sendFrom(api, "device-0000000000000t06", "5.5.5.2", -4);
  await api.POST(tom({ do: "approve", id: b.id }));
  for (const r of rows)
    r.created_at = new Date(Date.now() - (WAITING_DAYS + 1) * DAY).toISOString();
  assert.equal(rows.length, 2);
  await sendFrom(api, "device-0000000000000t07", "5.5.5.3", 0);
  assert.deepEqual(
    rows.map((r) => r.id).filter((id) => id === a.id || id === b.id),
    [b.id],
  );
  assert.equal(rows.length, 2, "the approved old one and the new one");
});

test("sends older than a day, and old waiting tags, are cleaned when Tom's list loads", async () => {
  const { api, rows, sends, sendAt } = world();
  await sendFrom(api, "device-0000000000000t08");
  sendAt[0] = Date.now() - DAY - 1000;
  rows[0]!.created_at = new Date(Date.now() - (WAITING_DAYS + 1) * DAY).toISOString();
  const list = await api.GET(
    new Request(SITE + "/api/tags?admin=1", {
      headers: { cookie: `${ADMIN_COOKIE}=${adminToken(KEY)}` },
    }),
  );
  assert.equal(list.status, 200);
  assert.equal(sends.length, 0);
  assert.equal(rows.length, 0);
  assert.deepEqual(((await list.json()) as { tags: unknown[] }).tags, []);
});
