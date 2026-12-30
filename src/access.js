import { getPlan } from "./catalog.js";

const ACTIVE_STATUSES = new Set(["active", "trialing"]);

export function canAccessProduct(subscription, productId, now = Date.now()) {
  if (!subscription || !ACTIVE_STATUSES.has(subscription.status)) return false;
  if (
    subscription.current_period_end &&
    Number(subscription.current_period_end) * 1000 <= now
  ) {
    return false;
  }
  const plan = getPlan(subscription.plan_id);
  return Boolean(plan?.products.includes(productId));
}

export function entitledProductIds(subscription, now = Date.now()) {
  if (!subscription || !ACTIVE_STATUSES.has(subscription.status)) return [];
  if (
    subscription.current_period_end &&
    Number(subscription.current_period_end) * 1000 <= now
  ) {
    return [];
  }
  return getPlan(subscription.plan_id)?.products ?? [];
}
