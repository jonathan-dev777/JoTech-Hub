import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import worker, { activeSubscription, verifyStripeSignature } from "../src/index.js";

function makeDb(subscription) {
  return {
    prepare() {
      return {
        bind() {
          return { first: async () => subscription };
        },
      };
    },
  };
}

async function authorize(productId, subscription, { emailVerified = true } = {}) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    assert.equal(JSON.parse(init.body).idToken, "firebase-id-token");
    return new Response(JSON.stringify({
      users: [{ localId: "user-123", email: "customer@example.com", emailVerified }],
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    return await worker.fetch(new Request("https://portal.example/api/apps/authorize", {
      method: "POST",
      headers: {
        origin: "https://portal.example",
        authorization: "Bearer firebase-id-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ productId }),
    }), { FIREBASE_API_KEY: "test-api-key", DB: makeDb(subscription) });
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("server-side app authorization enforces the configured plan", async () => {
  const blocked = await authorize("finance", { plan_id: "starter", status: "active" });
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).requiredPlan, "professional");

  const allowed = await authorize("finance", { plan_id: "business", status: "active" });
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).authorized, true);

  const unverified = await authorize("finance", { plan_id: "business", status: "active" }, { emailVerified: false });
  assert.equal(unverified.status, 403);
});

test("checkout refuses a second subscription for an existing Stripe subscription", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({
      users: [{ localId: "user-123", email: "customer@example.com", emailVerified: true }],
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const response = await worker.fetch(new Request("https://portal.example/api/billing/checkout", {
      method: "POST",
      headers: {
        origin: "https://portal.example",
        authorization: "Bearer firebase-id-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ planId: "starter" }),
    }), {
      FIREBASE_API_KEY: "test-api-key",
      STRIPE_SECRET_KEY: "sk_test_placeholder",
      STRIPE_PRICE_STARTER: "price_starter_test",
      DB: makeDb({
        plan_id: "starter",
        status: "active",
        stripe_customer_id: "cus_test",
        stripe_subscription_id: "sub_test",
      }),
    });
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /bereits ein Stripe-Abonnement/i);
    assert.equal(fetchCalls, 1, "only the Firebase token lookup should be requested");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("only active, non-expired Stripe states grant platform access", () => {
  assert.equal(activeSubscription({ status: "active" }), true);
  assert.equal(activeSubscription({ status: "trialing" }), true);
  assert.equal(activeSubscription({ status: "past_due" }), false);
  assert.equal(activeSubscription({ status: "active", current_period_end: 100 }, 101_000), false);
});

test("Stripe webhook signature accepts a current v1 signature and rejects tampering", async () => {
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({ id: "evt_example", type: "test.event" });
  const secret = "whsec_test_only";
  const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  assert.equal(await verifyStripeSignature(payload, `t=${timestamp},v1=${signature}`, secret), true);
  assert.equal(await verifyStripeSignature(`${payload} `, `t=${timestamp},v1=${signature}`, secret), false);
  assert.equal(await verifyStripeSignature(payload, `t=${timestamp - 900},v1=${signature}`, secret), false);
});
