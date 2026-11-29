import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_DAYS, handlers, sign } from "../../api/tags.ts";
import { ADMIN_COOKIE, adminToken } from "./admin.ts";
import { memoryDeps } from "./memory.ts";

const SECRET = "x".repeat(40);
const KEY = "test-admin-key-0123456789abcdef";
const SITE = "https://ttdevs.com";
const DAY = 86_400_000;

function world() {
  const { rows, blocks, deps } = memoryDeps(SECRET, async () => true, KEY);
  return { rows, blocks, api: handlers(() => deps) };
}
type Api = ReturnType<typeof handlers>;

const stroke = {
  tool: "fat",
  col: "#e8452c",
  seed: 1,
  pts: [0, 0, 0, 0.5, 10, 20, 16, 0.5],
  dr: [],
};
const spot = (x = -12) => ({ x, y: 3, w: 2.4, h: 1.35, turn: 0 });
/** Tom's own call: cookie, custom header, the site as origin. */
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
/** A visitor's send from one device and one address. */
const sendFrom = (api: Api, device: string, ip: string, x = -8) =>
  api.POST(
    new Request(SITE + "/api/tags", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: JSON.stringify({ name: "V", device, spot: spot(x), strokes: [stroke] }),
    }),
  );

test("Remove and block deletes the tag and blocks its device and its address, with no Undo row", async () => {
  const { api, rows, blocks } = world();
  await sendFrom(api, "device-00000000000000b1", "5.5.5.5");
  const id = rows[0]!.id;
  const ipHash = rows[0]!.ip_hash;
  const r = await api.POST(tom({ do: "block", id }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true }, "final: nothing to undo");
  assert.equal(rows.length, 0);
  assert.deepEqual(
    blocks.map((b) => [b.kind, b.value]),
    [
      ["device", "device-00000000000000b1"],
      ["address", ipHash],
    ],
  );
  for (const b of blocks) assert.ok(Math.abs(b.until - Date.now() - BLOCK_DAYS * DAY) < 5000);
  assert.equal(BLOCK_DAYS, 30);
});

test("a blocked device is refused, even from another address", async () => {
  const { api, rows } = world();
  await sendFrom(api, "device-00000000000000b2", "5.5.5.5");
  await api.POST(tom({ do: "block", id: rows[0]!.id }));
  const r = await sendFrom(api, "device-00000000000000b2", "6.6.6.6", -4);
  assert.equal(r.status, 429);
  const j = (await r.json()) as { error: string; until: string };
  assert.equal(j.error, "blocked");
  assert.ok(
    Math.abs(Date.parse(j.until) - Date.now() - BLOCK_DAYS * DAY) < 5000,
    "says until when",
  );
  assert.equal(rows.length, 0);
});

test("a blocked address is refused, even from another device", async () => {
  const { api, rows } = world();
  await sendFrom(api, "device-00000000000000b3", "5.5.5.5");
  await api.POST(tom({ do: "block", id: rows[0]!.id }));
  const r = await sendFrom(api, "device-00000000000000b4", "5.5.5.5", -4);
  assert.equal(r.status, 429);
  assert.equal(((await r.json()) as { error: string }).error, "blocked");
  const other = await sendFrom(api, "device-00000000000000b5", "7.7.7.7", -4);
  assert.equal(other.status, 200, "another device on another address is not blocked");
});

test("a block ends after 30 days", async () => {
  const { api, rows, blocks } = world();
  await sendFrom(api, "device-00000000000000b6", "5.5.5.5");
  await api.POST(tom({ do: "block", id: rows[0]!.id }));
  for (const b of blocks) b.until = Date.now() + 1000; // a second left
  assert.equal((await sendFrom(api, "device-00000000000000b6", "5.5.5.5")).status, 429);
  for (const b of blocks) b.until = Date.now() - 1; // over
  assert.equal((await sendFrom(api, "device-00000000000000b6", "5.5.5.5")).status, 200);
});

test("Remove and block on Tom's own tag adds no block", async () => {
  const { api, rows, blocks } = world();
  const made = await api.POST(tom({ do: "create", name: "Tom", spot: spot(), strokes: [stroke] }));
  const { id } = (await made.json()) as { id: string };
  assert.ok(rows[0]!.device.startsWith("tom:"));
  assert.equal((await api.POST(tom({ do: "block", id }))).status, 200);
  assert.equal(rows.length, 0);
  assert.equal(blocks.length, 0);
});

test("plain Remove blocks nothing and still answers with the Undo row", async () => {
  const { api, rows, blocks } = world();
  await sendFrom(api, "device-00000000000000b7", "5.5.5.5");
  const id = rows[0]!.id;
  const r = (await (await api.POST(tom({ do: "remove", id }))).json()) as { row?: { id: string } };
  assert.equal(r.row?.id, id);
  assert.equal(blocks.length, 0);
  assert.equal((await sendFrom(api, "device-00000000000000b7", "5.5.5.5")).status, 200);
});

test("the review page has Remove and block, and it works", async () => {
  const { api, rows, blocks } = world();
  await sendFrom(api, "device-00000000000000b8", "5.5.5.5");
  const id = rows[0]!.id;
  const sig = sign(SECRET, id);
  const html = await (
    await api.GET(new Request(`${SITE}/api/tags?review=${id}&sig=${sig}`))
  ).text();
  assert.match(
    html,
    /<a class="btn" href="\/api\/tags\?review=[^"]*&amp;do=block">Remove and block<\/a>/,
  );
  assert.match(html, /do=remove"><button class="">Remove</);
  // the button opens a question first: nothing is deleted until its own button is pressed
  const ask = await api.GET(new Request(`${SITE}/api/tags?review=${id}&sig=${sig}&do=block`));
  const asked = await ask.text();
  assert.match(asked, /Remove and block this tag\?/);
  assert.match(
    asked,
    /The tag is deleted and this device and address can&#39;t send a tag for 30 days\./,
  );
  assert.match(asked, /Cancel<\/a>/);
  assert.match(asked, /<button class="bad">Remove and block<\/button>/);
  assert.equal(rows.length, 1);
  assert.equal(blocks.length, 0);
  const done = await api.POST(
    new Request(`${SITE}/api/tags?review=${id}&sig=${sig}&do=block`, { method: "POST" }),
  );
  assert.equal(done.status, 200);
  assert.match(await done.text(), /can't send a tag for 30 days/);
  assert.equal(rows.length, 0);
  assert.equal(blocks.length, 2);
  assert.equal((await sendFrom(api, "device-00000000000000b8", "5.5.5.5")).status, 429);
});

test("Approve clears the tag's address; Remove and block on an approved tag blocks the device only", async () => {
  const { api, rows, blocks } = world();
  await sendFrom(api, "device-00000000000000b9", "5.5.5.5");
  const id = rows[0]!.id;
  assert.ok(rows[0]!.ip_hash, "a waiting tag keeps its address");
  await api.POST(tom({ do: "approve", id }));
  assert.ok(!rows[0]!.ip_hash, "an approved tag keeps none");
  await api.POST(tom({ do: "block", id }));
  assert.deepEqual(
    blocks.map((b) => [b.kind, b.value]),
    [["device", "device-00000000000000b9"]],
  );
  assert.equal((await sendFrom(api, "device-00000000000000ba", "5.5.5.5", -4)).status, 200);
});

test("a block that has ended is deleted on the next send", async () => {
  const { api, rows, blocks } = world();
  await sendFrom(api, "device-00000000000000bb", "5.5.5.5");
  await api.POST(tom({ do: "block", id: rows[0]!.id }));
  assert.equal(blocks.length, 2);
  for (const b of blocks) b.until = Date.now() - 1;
  await sendFrom(api, "device-00000000000000bc", "7.7.7.7", -4);
  assert.equal(blocks.length, 0);
});
