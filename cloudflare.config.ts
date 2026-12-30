import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

const databaseOptions = process.env.CF_D1_DATABASE_ID
  ? {
      id: process.env.CF_D1_DATABASE_ID,
      name: "jotech-platform-subscriptions",
    }
  : { name: "jotech-platform-subscriptions" };

export default defineConfig({
  worker: {
    name: "jotech-software-platform",
    entrypoint,
    compatibilityDate: "2026-12-12",
    assets: {
      runWorkerFirst: ["/api/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1(databaseOptions),
      FIREBASE_API_KEY: bindings.secret(),
      STRIPE_SECRET_KEY: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      STRIPE_PRICE_STARTER: bindings.secret(),
      STRIPE_PRICE_PROFESSIONAL: bindings.secret(),
      STRIPE_PRICE_BUSINESS: bindings.secret(),
    },
  },
});
