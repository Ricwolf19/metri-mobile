import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';

import { isNetworkFailure } from './network-errors';
import { scrubBreadcrumb, scrubSpan } from './telemetry-scrub';

/**
 * The app's single gateway to Sentry — nothing else imports
 * `@sentry/react-native`, so what leaves the device stays auditable in one file
 * and the legal copy (`features/legal/content.ts`) can stay true.
 *
 * The DSN is a public client key, not a secret; an empty string is a clean
 * no-op, and rotation ships as an OTA update. Off in dev builds — the in-app
 * sync panel covers debugging there.
 */
const SENTRY_DSN =
  'https://d7d375c91c1deb6670ce31e9476f7e22@o4511656635006976.ingest.us.sentry.io/4511843228844032';

const enabled = !!SENTRY_DSN && !__DEV__;

export const initTelemetry = (): void => {
  if (!enabled) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    // Identity is set explicitly as the account id only (setTelemetryUser);
    // never emails, names, or request bodies.
    sendDefaultPii: false,
    // Matches the web: enough tracing to see patterns, cheap enough to stay
    // inside the free tier.
    tracesSampleRate: 0.1,
    // A request's query string never leaves the phone: a search's URL holds the lifter's
    // words, which the legal copy promises are never logged (`telemetry-scrub.ts`).
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    beforeSendSpan: (span) => scrubSpan(span),
    // Losing signal is normal operation for an offline-first app, not a bug
    // report. Filtered here as well as in `captureError` so the SDK's own
    // unhandled-error hooks are covered too.
    beforeSend: (event, hint) =>
      isNetworkFailure(hint?.originalException) ||
      isNetworkFailure(event.exception?.values?.[0]?.value)
        ? null
        : event,
  });
  // With the fingerprint runtimeVersion policy + OTA, "which JS on which
  // binary" is the first triage question — answer it on every event.
  Sentry.setTag('runtimeVersion', Updates.runtimeVersion ?? 'unknown');
  Sentry.setTag('update', Updates.updateId ?? 'embedded');
  Sentry.setTag('channel', Updates.channel ?? 'none');
};

type RootComponent = React.ComponentType<Record<string, unknown>>;

/** Touch/navigation instrumentation + error boundary around the root layout. */
export const wrapRoot = (Root: RootComponent): RootComponent =>
  enabled ? Sentry.wrap(Root) : Root;

/** Account id only — pass null on sign-out. */
export const setTelemetryUser = (id: string | null): void => {
  if (!enabled) return;
  Sentry.setUser(id ? { id } : null);
};

/**
 * Report a handled error (guarded native calls, unexpected sync failures).
 *
 * Expected outcomes must not reach here: connectivity loss is filtered below,
 * and callers filter their own — a rejected password, a dismissed share sheet
 * or a refused session are answers, not defects.
 */
export const captureError = (error: unknown): void => {
  if (!enabled || isNetworkFailure(error)) return;
  Sentry.captureException(error);
};
