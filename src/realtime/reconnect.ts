import { IRealtimeEventEmitter } from './interfaces.js';

/**
 * Client-side reconnect logic (docs/realtime.md §5 ReconnectManager): "the
 * server provides two settings — `reconnect_enabled` and
 * `reconnect_interval_sec` — that SDKs read from the `connected` frame...
 * When the socket closes unexpectedly, the SDK waits `reconnect_interval_sec`
 * seconds (with exponential backoff up to a maximum cap) and re-initiates
 * the WebSocket handshake."
 *
 * connection.ts is the only owner of a `ReconnectManager` instance — no
 * other file schedules reconnect attempts.
 */
export interface ReconnectPolicy {
  enabled: boolean;
  /** Base interval in seconds — the documented `reconnect_interval_sec`. */
  intervalSec: number;
  /** Maximum reconnect attempts before giving up. `0` = unlimited (per docs/realtime.md §18). */
  maxAttempts: number;
}

const DEFAULT_POLICY: ReconnectPolicy = {
  enabled: true,
  intervalSec: 1,
  maxAttempts: 10,
};

/** Upper bound on the exponential backoff delay. The docs specify "a maximum cap" without a number — this is the SDK's implementation choice. */
const MAX_BACKOFF_MS = 30_000;

export class ReconnectManager {
  private attempts = 0;
  private policy: ReconnectPolicy = { ...DEFAULT_POLICY };
  private timer?: ReturnType<typeof setTimeout>;
  private cancelled = false;

  constructor(
    private readonly emitter: IRealtimeEventEmitter,
    private readonly reconnectFn: () => Promise<void>
  ) {}

  /** Updates the policy from the `connected` frame's `settings` object. */
  updatePolicy(policy: Partial<ReconnectPolicy>): void {
    this.policy = { ...this.policy, ...policy };
  }

  /** Resets the attempt counter and cancels any pending reconnect — called on a successful connect. */
  reset(): void {
    this.attempts = 0;
    this.cancelPendingTimer();
  }

  /** Cancels any pending reconnect attempt without resetting the counter — called on an explicit disconnect(). */
  cancel(): void {
    this.cancelled = true;
    this.cancelPendingTimer();
  }

  /** Schedules the next reconnect attempt with exponential backoff, honoring `reconnect_enabled`/`reconnect_max_attempts`. */
  scheduleReconnect(): void {
    this.cancelled = false;
    if (!this.policy.enabled) return;
    if (this.policy.maxAttempts > 0 && this.attempts >= this.policy.maxAttempts) return;

    const baseMs = Math.max(1, this.policy.intervalSec) * 1000;
    const delay = Math.min(baseMs * Math.pow(2, this.attempts), MAX_BACKOFF_MS);

    this.timer = setTimeout(() => {
      if (this.cancelled) return;
      this.attempts += 1;
      this.emitter.emit('reconnect', { attempt: this.attempts });
      this.reconnectFn().catch(() => {
        this.scheduleReconnect();
      });
    }, delay);
  }

  private cancelPendingTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}
