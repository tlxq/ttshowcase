import { test } from "node:test";
import assert from "node:assert/strict";
import { dbUrl } from "./dbUrl.ts";

test("the site's own role is preferred, the owner address is the fallback", () => {
  assert.equal(dbUrl({ TAGS_DATABASE_URL: "own", DATABASE_URL: "owner" }), "own");
  assert.equal(dbUrl({ DATABASE_URL: "owner" }), "owner");
  assert.equal(dbUrl({ TAGS_DATABASE_URL: "", DATABASE_URL: "owner" }), "owner");
  assert.equal(dbUrl({}), undefined);
});
