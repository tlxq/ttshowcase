import { test } from "node:test";
import assert from "node:assert/strict";
import { sweepHandler } from "../../api/sweep.ts";
import { WAITING_DAYS } from "../../api/tags.ts";
import { memoryDeps } from "./memory.ts";

const SECRET = "c".repeat(40);
const call = (headers: Record<string, string> = {}) =>
  new Request("https://ttdevs.com/api/sweep", { headers });

function world(secret: string | undefined = SECRET) {
  const { rows, deps } = memoryDeps("x".repeat(40), async () => true, "k".repeat(32));
  let runs = 0;
  const get = sweepHandler(() => ({
    secret,
    sweep: () => {
      runs++;
      return deps.db.sweep();
    },
  }));
  return { rows, get, runs: () => runs };
}

test("the sweep endpoint says 401 and sweeps nothing without the secret or with a wrong one", async () => {
  const { get, runs } = world();
  assert.equal((await get(call())).status, 401);
  assert.equal((await get(call({ authorization: "Bearer wrong" }))).status, 401);
  assert.equal((await get(call({ authorization: SECRET }))).status, 401, "needs the Bearer word");
  assert.equal(runs(), 0);
});

test("the sweep endpoint fails closed when CRON_SECRET isn't set", async () => {
  const { get, runs } = world(undefined);
  assert.equal((await get(call())).status, 401);
  assert.equal((await get(call({ authorization: "Bearer " }))).status, 401);
  assert.equal((await get(call({ authorization: "Bearer undefined" }))).status, 401);
  assert.equal(runs(), 0);
});

test("with the right secret the endpoint runs the store's sweep and reports the counts", async () => {
  const { get, rows, runs } = world();
  const old = new Date(Date.now() - (WAITING_DAYS + 1) * 86_400_000).toISOString();
  const fresh = new Date().toISOString();
  const row = (id: string, created_at: string) =>
    ({
      id,
      created_at,
      status: "waiting",
      device: id,
      name: "V",
      strokes: [],
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      turn: 0,
    }) as never;
  rows.push(row("old", old), row("fresh", fresh));
  const r = await get(call({ authorization: `Bearer ${SECRET}` }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { swept: { tags: 1, sends: 0, blocks: 0 } });
  assert.equal(runs(), 1);
  assert.deepEqual(
    rows.map((x) => x.id),
    ["fresh"],
  );
});

test("a store that isn't set up answers 503, but only to the right secret", async () => {
  const get = sweepHandler(() => ({ secret: SECRET, sweep: null }));
  assert.equal((await get(call())).status, 401);
  assert.equal((await get(call({ authorization: `Bearer ${SECRET}` }))).status, 503);
});
