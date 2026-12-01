/**
 * The tag store in memory, for the unit tests and for the pitch's local store (tools/tags/local.mjs). Same rules as
 * the live one in api/tags.ts, nothing is kept after the process ends.
 */
import { randomUUID } from "node:crypto";
import { overlaps, wallOf, WAITING_DAYS, type Deps, type Status } from "../../api/tags.ts";

type Row = Parameters<Deps["db"]["insert"]>[0] & {
  id: string;
  created_at: string;
  status: Status;
};

export function memoryDeps(secret: string, mail: Deps["mail"], adminKey: string | null = null) {
  const rows: Row[] = [];
  const sends: string[] = [];
  const sendAt: number[] = []; // when each send was made, in step with sends
  const blocks: { kind: string; value: string; until: number }[] = [];
  const deps: Deps = {
    secret,
    adminKey,
    db: {
      async byDevice(device) {
        return rows.filter((r) => r.device === device).length;
      },
      async byAddress(ipHash) {
        return sends.filter((s) => s === ipHash).length;
      },
      async waiting() {
        return rows.filter((r) => r.status === "waiting").length;
      },
      async held() {
        return rows.filter((r) => r.status === "waiting");
      },
      async taken() {
        return [...rows];
      },
      async insert(t) {
        // one step, like the real store's: nothing is awaited between the checks and the push
        if (rows.some((r) => r.device === t.device)) return "one-tag";
        if (rows.some((r) => overlaps(r, t))) return "spot-taken";
        const id = randomUUID();
        sends.push(t.ip_hash);
        sendAt.push(Date.now());
        rows.push({ ...t, id, created_at: new Date().toISOString(), status: "waiting" });
        return id;
      },
      async sweep() {
        const before = { tags: rows.length, sends: sends.length, blocks: blocks.length };
        for (let i = blocks.length - 1; i >= 0; i--)
          if (blocks[i]!.until < Date.now()) blocks.splice(i, 1);
        const old = Date.now() - WAITING_DAYS * 86_400_000;
        for (let i = rows.length - 1; i >= 0; i--)
          if (rows[i]!.status === "waiting" && Date.parse(rows[i]!.created_at) < old)
            rows.splice(i, 1);
        for (let i = sends.length - 1; i >= 0; i--)
          if (sendAt[i]! < Date.now() - 86_400_000) {
            sends.splice(i, 1);
            sendAt.splice(i, 1);
          }
        return {
          tags: before.tags - rows.length,
          sends: before.sends - sends.length,
          blocks: before.blocks - blocks.length,
        };
      },
      async takeDown(id, device) {
        const i = rows.findIndex(
          (r) => r.id === id && r.device === device && !device.startsWith("tom:"),
        );
        if (i < 0) return false;
        rows.splice(i, 1);
        return true;
      },
      async refund(ipHash) {
        const i = sends.lastIndexOf(ipHash);
        if (i >= 0) {
          sends.splice(i, 1);
          sendAt.splice(i, 1);
        }
      },
      async drop(id) {
        const i = rows.findIndex((r) => r.id === id);
        if (i >= 0) rows.splice(i, 1);
      },
      async blocked(device, ipHash) {
        const ends = blocks
          .filter(
            (b) =>
              b.until > Date.now() &&
              ((b.kind === "device" && b.value === device) ||
                (b.kind === "address" && b.value === ipHash)),
          )
          .map((b) => b.until);
        return ends.length ? new Date(Math.max(...ends)).toISOString() : null;
      },
      async dropAndBlock(id, entries, days) {
        await this.block(entries, days); // the block first, as the real store's one step
        await this.drop(id);
      },
      async block(entries, days) {
        for (const e of entries) {
          const until = Date.now() + days * 86_400_000;
          const old = blocks.find((b) => b.kind === e.kind && b.value === e.value);
          if (old) old.until = until;
          else blocks.push({ ...e, until });
        }
      },
      async get(id) {
        return rows.find((r) => r.id === id) ?? null;
      },
      async approve(id) {
        const r = rows.find((r) => r.id === id)!;
        r.status = "up";
        r.ip_hash = ""; // no address kept once approved (the real store sets null)
      },
      async everything(most) {
        const up = rows.filter((r) => r.status === "up").slice(-most);
        return rows.filter((r) => r.status === "waiting" || up.includes(r));
      },
      async update(id, spot) {
        const r = rows.find((r) => r.id === id);
        if (r) Object.assign(r, spot);
      },
      async insertUp(t) {
        const id = t.id ?? randomUUID();
        if (rows.some((r) => r.id === id || r.device === t.device))
          throw Object.assign(new Error("duplicate"), { code: "23505" });
        rows.push({ ...t, ip_hash: "", id, created_at: t.created_at ?? new Date().toISOString() });
        return id;
      },
      async full(id) {
        return rows.find((r) => r.id === id) ?? null;
      },
      async up(most, wall) {
        return rows.filter((r) => r.status === "up" && wallOf(r) === wall).slice(-most);
      },
      async statuses(ids) {
        return rows.filter((r) => ids.includes(r.id)).map(({ id, status }) => ({ id, status }));
      },
    },
    mail,
  };
  return { rows, sends, sendAt, blocks, deps };
}
