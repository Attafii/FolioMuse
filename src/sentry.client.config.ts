// This file configures the initialization of Sentry on the client.
// The config you add here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { isPrivateTelemetry,safeBreadcrumb,safeEvent } from "@/lib/member-telemetry";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampler: context => isPrivateTelemetry(context.name) ? 0 : 1,
  sendDefaultPii: false,
  beforeSend: safeEvent,
  beforeSendTransaction: safeEvent,
  beforeBreadcrumb: safeBreadcrumb,

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false,

  // Session recording spans SPA navigations; do not risk recording private account/workspace content.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
});
