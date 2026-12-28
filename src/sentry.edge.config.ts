// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { isPrivateTelemetry,safeBreadcrumb,safeEvent } from "@/lib/member-telemetry";

Sentry.init({
  dsn: process.env.SENTRY_DSN,

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampler: context => isPrivateTelemetry(context.name) ? 0 : 1,
  sendDefaultPii: false,
  beforeSend: safeEvent,
  beforeSendTransaction: safeEvent,
  beforeBreadcrumb: safeBreadcrumb,

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false,
});
