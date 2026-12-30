import test from "node:test";
import assert from "node:assert/strict";
import { canAccessProduct, entitledProductIds } from "../src/access.js";

test("Starter only unlocks FileVault", () => {
  const subscription = { plan_id: "starter", status: "active" };
  assert.equal(canAccessProduct(subscription, "filevault"), true);
  assert.equal(canAccessProduct(subscription, "finance"), false);
  assert.equal(canAccessProduct(subscription, "productivity"), false);
});

test("Professional includes finance but not productivity", () => {
  const subscription = { plan_id: "professional", status: "active" };
  assert.deepEqual(entitledProductIds(subscription), ["filevault", "finance"]);
  assert.equal(canAccessProduct(subscription, "productivity"), false);
});

test("Business unlocks the three configured products", () => {
  const subscription = { plan_id: "business", status: "active" };
  assert.deepEqual(entitledProductIds(subscription), [
    "filevault",
    "finance",
    "productivity",
  ]);
});

test("missing, canceled, unknown and expired subscriptions grant nothing", () => {
  assert.deepEqual(entitledProductIds(null), []);
  assert.equal(
    canAccessProduct({ plan_id: "business", status: "canceled" }, "filevault"),
    false,
  );
  assert.equal(
    canAccessProduct({ plan_id: "unknown", status: "active" }, "filevault"),
    false,
  );
  assert.equal(
    canAccessProduct(
      { plan_id: "business", status: "active", current_period_end: 100 },
      "filevault",
      101_000,
    ),
    false,
  );
});
