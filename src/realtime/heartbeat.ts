import { IRealtimeConnection } from './interfaces.js';

const DEFAULT_HEARTBEAT_INTERVAL_SEC = 30;
const PING_TIMEOUT_MS = 10_000;

/**
 * Sends the application-level JSON `{"type":"ping"}` heartbeat documented
 * in docs/realtime.md §12 (Message Reference — `ping`/`pong`) and §5
 * (HeartbeatManager), on the interval the server communicated in the
 * `connected` frame's `settings.heartbeat_interval_sec`. This confirms
 * application-level liveness in addition to the WebSocket-protocol-level
 * ping/pong control frames the browser/runtime already answers
 * automatically.
 *
 * connection.ts is the only owner of a `HeartbeatManager` instance — no
 * other file starts its own heartbeat timer.
 */
export class HeartbeatManager {
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly connection: IRealtimeConnection) {}

  /** Starts sending a `ping` every `intervalSec` seconds. Replaces any previously running timer. */
  start(intervalSec: number = DEFAULT_HEARTBEAT_INTERVAL_SEC): void {
    this.stop();
    const intervalMs = Math.max(1, intervalSec) * 1000;
    this.timer = setInterval(() => {
      // A missed pong surfaces through the connection's own timeout/close
      // handling (the server evicts unresponsive connections) — the
      // heartbeat itself does not force-close the socket.
      void this.ping().catch(() => undefined);
    }, intervalMs);
  }

  /** Stops the heartbeat timer, e.g. on disconnect. */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  /** Sends a single `ping` and resolves once the matching `pong` arrives. */
  async ping(timeoutMs: number = PING_TIMEOUT_MS): Promise<void> {
    await this.connection.sendAndAwait({ type: 'ping' }, timeoutMs);
  }
}
