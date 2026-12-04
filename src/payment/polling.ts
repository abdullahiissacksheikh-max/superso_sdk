import { PollingError } from './errors.js';
import { IStripePaymentIntentsModule, IStripePollingModule } from './interfaces.js';
import { PaymentIntent, PollingOptions, PollingResult } from './types.js';

const DEFAULT_INTERVAL_MS = 5000;
const DEFAULT_MAX_ATTEMPTS = 12;

/** PaymentIntent statuses that stop polling — docs/payment-gateways/stripe.md §7/§12. `requires_payment_method` is deliberately NOT terminal: per §11 "Why `requires_payment_method` After Payment Sheet", it can still resolve to `succeeded` on a later poll while the Flutter SDK is confirming the PI with Stripe. */
const TERMINAL_STATUSES = new Set(['succeeded', 'canceled']);

function isTerminal(status: string): boolean {
  return TERMINAL_STATUSES.has(status);
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new PollingError('Polling was aborted before the PaymentIntent settled.'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new PollingError('Polling was aborted before the PaymentIntent settled.'));
      },
      { once: true }
    );
  });
}

/**
 * PollingModule — `payment.stripe.polling` (docs/payment-gateways/stripe.md
 * §11 "Payment Confirmation — Polling"). This implementation uses polling
 * as the confirmation mechanism — Stripe webhooks are not used anywhere in
 * this backend.
 *
 * Every method here is a pure client-side convenience built entirely on
 * top of `paymentIntents.get()` (`GET /v1/stripe/payment-intents/:piId`,
 * which itself queries the live Stripe API on every call and syncs the
 * database before responding). No method in this file makes an HTTP
 * request of its own, and no polling loop, interval, or timeout logic is
 * ever exposed directly to the developer — "Never expose polling logic to
 * developers" per the mission.
 *
 * Default cadence matches the doc's own recommendation: a 5-second
 * interval, 12 attempts (60 seconds total).
 */
export class PollingModule implements IStripePollingModule {
  constructor(private readonly paymentIntents: IStripePaymentIntentsModule) {}

  /** Polls `paymentIntents.get(piId)` until the status is `succeeded`/`canceled`, or `maxAttempts` is exhausted. Resolves either way — `result.settled` tells you which happened; it never throws on an ordinary timeout, matching the doc's "still processing, check again later" guidance. Throws `PollingError` only if `options.signal` aborts early. */
  async wait(piId: string, options?: PollingOptions): Promise<PollingResult> {
    const intervalMs = options?.intervalMs ?? DEFAULT_INTERVAL_MS;
    const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

    let attempts = 0;
    let latest: PaymentIntent | undefined;

    while (attempts < maxAttempts) {
      await delay(intervalMs, options?.signal);
      latest = await this.paymentIntents.get(piId);
      attempts += 1;
      if (isTerminal(latest.status)) {
        return { paymentIntent: latest, settled: true, attempts };
      }
    }

    if (!latest) {
      latest = await this.paymentIntents.get(piId);
    }
    return { paymentIntent: latest, settled: isTerminal(latest.status), attempts };
  }

  /** A single live status check — a thin alias for `paymentIntents.get(piId)`, kept under `polling` purely for discoverability alongside `wait()`/`watch()`. */
  status(piId: string): Promise<PaymentIntent> {
    return this.paymentIntents.get(piId);
  }

  /** Polls in the background, invoking `onUpdate` after every poll (whether or not the status changed) until a terminal status is reached or `options.maxAttempts` is exhausted. Returns a function that cancels polling early — always call it (e.g. on component unmount) to avoid a dangling timer. */
  watch(piId: string, onUpdate: (paymentIntent: PaymentIntent) => void, options?: PollingOptions): () => void {
    const intervalMs = options?.intervalMs ?? DEFAULT_INTERVAL_MS;
    const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = () => {
      if (cancelled) return;
      timer = setTimeout(async () => {
        if (cancelled) return;
        let paymentIntent: PaymentIntent;
        try {
          paymentIntent = await this.paymentIntents.get(piId);
        } catch {
          // A transient network/API error should not silently kill a
          // background watcher — retry on the next scheduled tick instead
          // of surfacing the error through `onUpdate`.
          attempts += 1;
          if (!cancelled && attempts < maxAttempts) tick();
          return;
        }
        if (cancelled) return;
        onUpdate(paymentIntent);
        attempts += 1;
        if (!cancelled && attempts < maxAttempts && !isTerminal(paymentIntent.status)) {
          tick();
        }
      }, intervalMs);
    };

    tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }
}
