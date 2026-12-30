import { PLANS, PRODUCTS, getPlan, requiredPlan } from "./catalog.js";
import { canAccessProduct, entitledProductIds } from "./access.js";

const STRIPE_API = "https://api.stripe.com/v1";
const FIREBASE_LOOKUP = "https://identitytoolkit.googleapis.com/v1/accounts:lookup";
const EVENT_TYPES = new Set(["account_created", "signed_in", "profile_updated"]);
const ACTIVITY_LABELS = {
  account_created: "Benutzerkonto erstellt",
  signed_in: "Anmeldung",
  profile_updated: "Profil aktualisiert",
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}

function requireSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    throw new HttpError(403, "Diese Herkunft ist nicht zugelassen.");
  }
}

async function requestJson(request, maxBytes = 10_000) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw new HttpError(413, "Die Anfrage ist zu groß.");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, "Die Anfrage ist zu groß.");
  }
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new HttpError(400, "Die Anfrage enthält kein gültiges JSON.");
  }
}

async function verifyFirebaseUser(request, env, { requireVerified = false } = {}) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new HttpError(401, "Bitte melde dich erneut an.");
  if (!env.FIREBASE_API_KEY) {
    throw new HttpError(503, "Die Firebase-Serverprüfung ist noch nicht konfiguriert.");
  }

  const response = await fetch(`${FIREBASE_LOOKUP}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: token }),
  });
  if (!response.ok) throw new HttpError(401, "Deine Anmeldung ist ungültig oder abgelaufen.");
  const result = await response.json();
  const user = result.users?.[0];
  if (!user?.localId) throw new HttpError(401, "Deine Anmeldung konnte nicht bestätigt werden.");
  if (requireVerified && !user.emailVerified) {
    throw new HttpError(403, "Bitte bestätige zuerst deine E-Mail-Adresse.");
  }
  return {
    uid: user.localId,
    email: user.email ?? "",
    displayName: user.displayName ?? "",
    emailVerified: Boolean(user.emailVerified),
  };
}

async function readSubscription(env, userId) {
  if (!env.DB) throw new HttpError(503, "Die Abo-Datenbank ist noch nicht verbunden.");
  try {
    return await env.DB.prepare(
      `SELECT plan_id, status, stripe_customer_id, stripe_subscription_id,
              current_period_end, cancel_at_period_end, updated_at
       FROM subscriptions WHERE user_id = ?1 LIMIT 1`,
    ).bind(userId).first();
  } catch {
    throw new HttpError(503, "Die Abo-Datenbank ist noch nicht eingerichtet.");
  }
}

function publicSubscription(subscription) {
  if (!subscription) {
    return { plan_id: null, status: "inactive", current_period_end: null, cancel_at_period_end: false };
  }
  return {
    plan_id: getPlan(subscription.plan_id) ? subscription.plan_id : null,
    status: subscription.status,
    current_period_end: subscription.current_period_end ?? null,
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    has_billing_profile: Boolean(subscription.stripe_customer_id),
  };
}

function configuredPrice(env, planId) {
  return env[`STRIPE_PRICE_${planId.toUpperCase()}`] || "";
}

function requireStripeTestMode(env) {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_SECRET_KEY.startsWith("sk_test_")) {
    throw new HttpError(503, "Stripe ist nicht im Testmodus konfiguriert.");
  }
}

async function stripeRequest(env, path, { method = "GET", body } = {}) {
  const response = await fetch(`${STRIPE_API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(body ? { body: body.toString() } : {}),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new HttpError(502, data.error?.message || "Stripe konnte die Anfrage nicht verarbeiten.");
  }
  return data;
}

function stripePricePlan(env, subscription) {
  const priceId = subscription.items?.data?.[0]?.price?.id;
  return PLANS.find((plan) => configuredPrice(env, plan.id) === priceId)?.id ?? null;
}

async function saveStripeSubscription(env, subscription, fallback = {}) {
  const userId = subscription.metadata?.firebase_uid || fallback.userId;
  const planId = subscription.metadata?.plan_id || fallback.planId || stripePricePlan(env, subscription);
  if (!userId || !getPlan(planId) || !env.DB) return;

  await env.DB.prepare(
    `INSERT INTO subscriptions
      (user_id, plan_id, status, stripe_customer_id, stripe_subscription_id,
       current_period_end, cancel_at_period_end, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id) DO UPDATE SET
       plan_id = excluded.plan_id,
       status = excluded.status,
       stripe_customer_id = excluded.stripe_customer_id,
       stripe_subscription_id = excluded.stripe_subscription_id,
       current_period_end = excluded.current_period_end,
       cancel_at_period_end = excluded.cancel_at_period_end,
       updated_at = CURRENT_TIMESTAMP`,
  ).bind(
    userId,
    planId,
    subscription.status || "incomplete",
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id ?? null,
    subscription.id,
    subscription.current_period_end ?? subscription.items?.data?.[0]?.current_period_end ?? null,
    subscription.cancel_at_period_end ? 1 : 0,
  ).run();
}

async function verifyStripeSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  let timestampValue = "";
  const signatures = [];
  for (const part of signatureHeader.split(",")) {
    const [key, value] = part.split("=", 2);
    if (key === "t") timestampValue = value || "";
    if (key === "v1" && value) signatures.push(value);
  }
  const timestamp = Number(timestampValue);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  );
  const expected = [...new Uint8Array(signed)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some((candidate) => {
    if (candidate.length !== expected.length) return false;
    let difference = 0;
    for (let index = 0; index < expected.length; index += 1) {
      difference |= expected.charCodeAt(index) ^ candidate.charCodeAt(index);
    }
    return difference === 0;
  });
}

async function handleStripeWebhook(request, env) {
  requireStripeTestMode(env);
  if (!env.STRIPE_WEBHOOK_SECRET || !env.DB) {
    throw new HttpError(503, "Der Stripe-Test-Webhook ist noch nicht konfiguriert.");
  }
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) throw new HttpError(413, "Der Webhook ist zu groß.");
  const valid = await verifyStripeSignature(
    rawBody,
    request.headers.get("stripe-signature"),
    env.STRIPE_WEBHOOK_SECRET,
  );
  if (!valid) throw new HttpError(400, "Die Stripe-Signatur ist ungültig.");

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new HttpError(400, "Der Stripe-Webhook enthält kein gültiges JSON.");
  }
  if (!event.id || !event.type) throw new HttpError(400, "Der Stripe-Webhook ist unvollständig.");
  const duplicate = await env.DB.prepare(
    "SELECT event_id FROM processed_stripe_events WHERE event_id = ?1 LIMIT 1",
  ).bind(event.id).first();
  if (duplicate) return json({ received: true, duplicate: true });

  const object = event.data?.object;
  if (event.type === "checkout.session.completed" && object?.mode === "subscription" && object.subscription) {
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : object.subscription.id;
    const subscription = await stripeRequest(env, `/subscriptions/${encodeURIComponent(subscriptionId)}`);
    await saveStripeSubscription(env, subscription, {
      userId: object.metadata?.firebase_uid,
      planId: object.metadata?.plan_id,
    });
  } else if (
    ["customer.subscription.created", "customer.subscription.updated"].includes(event.type) &&
    object?.id
  ) {
    await saveStripeSubscription(env, object);
  } else if (event.type === "customer.subscription.deleted" && object?.id) {
    const userId = object.metadata?.firebase_uid;
    if (userId) {
      await env.DB.prepare(
        `UPDATE subscriptions SET status = 'canceled', current_period_end = ?1,
         cancel_at_period_end = 0, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ?2 AND stripe_subscription_id = ?3`,
      ).bind(object.current_period_end ?? object.items?.data?.[0]?.current_period_end ?? null, userId, object.id).run();
    }
  }

  await env.DB.prepare(
    "INSERT INTO processed_stripe_events (event_id) VALUES (?1) ON CONFLICT(event_id) DO NOTHING",
  ).bind(event.id).run();
  return json({ received: true });
}

function activeSubscription(subscription) {
  if (!subscription || !["active", "trialing"].includes(subscription.status)) return false;
  return !subscription.current_period_end || Number(subscription.current_period_end) * 1000 > Date.now();
}

async function logActivity(env, userId, eventType) {
  if (!EVENT_TYPES.has(eventType) || !env.DB) return;
  await env.DB.prepare(
    "INSERT INTO activity_log (user_id, event_type) VALUES (?1, ?2)",
  ).bind(userId, eventType).run();
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === "GET" && path === "/api/health") {
    return json({ ok: true, firebase: Boolean(env.FIREBASE_API_KEY), database: Boolean(env.DB) });
  }
  if (request.method === "GET" && path === "/api/catalog") {
    return json({ products: PRODUCTS, plans: PLANS });
  }
  if (request.method === "POST" && path === "/api/billing/webhook") {
    return handleStripeWebhook(request, env);
  }

  requireSameOrigin(request);

  if (request.method === "GET" && path === "/api/me") {
    const user = await verifyFirebaseUser(request, env);
    const subscription = await readSubscription(env, user.uid);
    const entitled = entitledProductIds(subscription);
    return json({
      account: user,
      subscription: publicSubscription(subscription),
      products: entitled,
    });
  }

  if (path === "/api/activity" && request.method === "GET") {
    const user = await verifyFirebaseUser(request, env);
    if (!env.DB) throw new HttpError(503, "Die Aktivitätsdatenbank ist noch nicht verbunden.");
    const result = await env.DB.prepare(
      `SELECT event_type, created_at FROM activity_log
       WHERE user_id = ?1 ORDER BY id DESC LIMIT 12`,
    ).bind(user.uid).all();
    return json({ activities: (result.results || []).map((item) => ({
      type: item.event_type,
      label: ACTIVITY_LABELS[item.event_type] || "Kontoaktivität",
      created_at: item.created_at,
    })) });
  }

  if (path === "/api/activity" && request.method === "POST") {
    const user = await verifyFirebaseUser(request, env);
    const body = await requestJson(request, 2_000);
    if (!EVENT_TYPES.has(body.type)) throw new HttpError(400, "Diese Aktivität kann nicht gespeichert werden.");
    await logActivity(env, user.uid, body.type);
    return json({ saved: true }, 201);
  }

  if (path === "/api/apps/authorize" && request.method === "POST") {
    const user = await verifyFirebaseUser(request, env, { requireVerified: true });
    const body = await requestJson(request, 2_000);
    const product = PRODUCTS.find((item) => item.id === body.productId);
    if (!product) throw new HttpError(404, "Dieses Produkt gibt es nicht.");
    const subscription = await readSubscription(env, user.uid);
    if (!activeSubscription(subscription) || !canAccessProduct(subscription, product.id)) {
      const plan = requiredPlan(product.id);
      return json({
        authorized: false,
        requiredPlan: plan?.id ?? null,
        message: "Dieses Produkt ist in deinem aktuellen Tarif nicht freigeschaltet.",
      }, 403);
    }
    if (!product.url) {
      return json({ authorized: true, available: false, message: "Für FileVault ist noch keine öffentliche Produkt-URL eingerichtet." }, 409);
    }
    return json({ authorized: true, available: true, url: product.url });
  }

  if (path === "/api/billing/checkout" && request.method === "POST") {
    requireStripeTestMode(env);
    const user = await verifyFirebaseUser(request, env, { requireVerified: true });
    const body = await requestJson(request, 2_000);
    const plan = getPlan(body.planId);
    const priceId = plan && configuredPrice(env, plan.id);
    if (!plan || !priceId) throw new HttpError(503, "Für diesen Tarif ist noch kein Stripe-Testpreis hinterlegt.");

    const subscription = await readSubscription(env, user.uid);
    if (
      subscription?.stripe_subscription_id &&
      !["canceled", "incomplete_expired"].includes(subscription.status)
    ) {
      throw new HttpError(409, "Für dein Konto besteht bereits ein Stripe-Abonnement. Tarifwechsel und Kündigung laufen über die Stripe-Verwaltung.");
    }
    const params = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      client_reference_id: user.uid,
      success_url: `${url.origin}/#subscription?checkout=success`,
      cancel_url: `${url.origin}/#pricing`,
      "metadata[firebase_uid]": user.uid,
      "metadata[plan_id]": plan.id,
      "subscription_data[metadata][firebase_uid]": user.uid,
      "subscription_data[metadata][plan_id]": plan.id,
    });
    if (subscription?.stripe_customer_id) params.set("customer", subscription.stripe_customer_id);
    else if (user.email) params.set("customer_email", user.email);

    const session = await stripeRequest(env, "/checkout/sessions", { method: "POST", body: params });
    if (!session.url) throw new HttpError(502, "Stripe hat keinen Checkout-Link zurückgegeben.");
    return json({ url: session.url });
  }

  if (path === "/api/billing/portal" && request.method === "POST") {
    requireStripeTestMode(env);
    const user = await verifyFirebaseUser(request, env, { requireVerified: true });
    const subscription = await readSubscription(env, user.uid);
    if (!subscription?.stripe_customer_id) {
      throw new HttpError(404, "Für dein Konto ist noch kein Stripe-Abonnement hinterlegt.");
    }
    const params = new URLSearchParams({
      customer: subscription.stripe_customer_id,
      return_url: `${url.origin}/#subscription`,
    });
    const session = await stripeRequest(env, "/billing_portal/sessions", { method: "POST", body: params });
    if (!session.url) throw new HttpError(502, "Stripe hat keinen Verwaltungslink zurückgegeben.");
    return json({ url: session.url });
  }

  if (request.method === "GET" && env.ASSETS) return env.ASSETS.fetch(request);
  throw new HttpError(404, "Dieser API-Endpunkt wurde nicht gefunden.");
}

export default {
  async fetch(request, env) {
    try {
      return await handleApi(request, env);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      const message = error instanceof HttpError ? error.message : "Die Anfrage konnte nicht abgeschlossen werden.";
      return json({ error: message }, status);
    }
  },
};

export { verifyStripeSignature, activeSubscription };
