import { TimeoutError } from './errors.js';
import { IRealtimeEventEmitter } from './interfaces.js';
import { CorrelatedFrame, ErrorFrame, OutboundMessage } from './protocol.js';
import { mapRealtimeErrorFrame } from './errors.js';

/**
 * Request/response correlation for the request-`id` pattern documented
 * throughout docs/realtime.md §12: every `subscribe`, `unsubscribe`,
 * `publish`, and `presence` message may carry a client-generated `id`,
 * which the server echoes back on its acknowledgement frame (`subscribed`,
 * `unsubscribed`, `published`, `presence_set`) or on an `error` frame.
 *
 * This is the single place that correlation happens — channels.ts,
 * broadcast.ts, and presence.ts all call `connection.sendAndAwait()`
 * (connection.ts), which delegates to a `MessageCorrelator` instance here,
 * instead of each maintaining its own pending-request bookkeeping.
 */

let requestCounter = 0;

/** Generates a unique client request `id`. The only place request IDs are generated. */
export function generateRequestId(prefix = 'req'): string {
  requestCounter += 1;
  return `${prefix}-${Date.now()}-${requestCounter}`;
}

/** Internal emitter event carrying every decoded frame, used only by the correlator. Never part of the public API. */
export const RAW_FRAME_EVENT = '__frame__';

interface PendingRequest {
  resolve: (frame: OutboundMessage) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class MessageCorrelator {
  private readonly pending = new Map<string, PendingRequest>();

  constructor(private readonly emitter: IRealtimeEventEmitter) {
    this.emitter.on<OutboundMessage>(RAW_FRAME_EVENT, (frame) => this.handleFrame(frame));
  }

  /**
   * Registers a pending request under `id`, resolving when a frame with a
   * matching `id` arrives (or rejecting if that frame is an `error`),
   * and rejecting with `TimeoutError` if no matching frame arrives within
   * `timeoutMs`.
   */
  register<T extends OutboundMessage>(id: string, timeoutMs: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new TimeoutError(`Realtime request "${id}" timed out after ${timeoutMs}ms waiting for a server response.`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (frame: OutboundMessage) => void,
        reject,
        timer,
      });
    });
  }

  private handleFrame(frame: OutboundMessage): void {
    const id = (frame as CorrelatedFrame).id;
    if (!id) return;
    const entry = this.pending.get(id);
    if (!entry) return;

    this.pending.delete(id);
    clearTimeout(entry.timer);

    if (frame.type === 'error') {
      entry.reject(mapRealtimeErrorFrame(frame as ErrorFrame));
    } else {
      entry.resolve(frame);
    }
  }

  /** Rejects every pending request. Called on disconnect so callers never hang forever. */
  rejectAll(reason: Error): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(reason);
      this.pending.delete(id);
    }
  }
}
