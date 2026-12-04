import { IRealtimeEventEmitter, RealtimeEventHandler } from './interfaces.js';

/**
 * Named SDK-level events every application can `.on()` (docs/realtime.md
 * EVENT SYSTEM requirement). `event` fires for every decoded `event` frame
 * (database bridge + custom broadcast delivery); the others mirror the
 * connection/channel/presence lifecycle.
 */
export const REALTIME_EVENTS = [
  'connected',
  'disconnected',
  'event',
  'presence',
  'broadcast',
  'error',
  'reconnect',
  'subscribed',
  'unsubscribed',
] as const;

export type RealtimeEventName = (typeof REALTIME_EVENTS)[number];

/**
 * RealtimeEventEmitter is the single shared dispatch point for the whole
 * module. connection.ts, channels.ts, presence.ts, and broadcast.ts all
 * feed decoded frames and lifecycle notifications into one instance of
 * this emitter (owned by realtime.ts) rather than each keeping their own
 * listener map — this is what lets application code write
 * `realtime.on('event', handler)` once and receive everything.
 */
export class RealtimeEventEmitter implements IRealtimeEventEmitter {
  private readonly listeners = new Map<string, Set<RealtimeEventHandler>>();

  on<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void {
    const set = this.listeners.get(event) ?? new Set<RealtimeEventHandler>();
    set.add(handler as RealtimeEventHandler);
    this.listeners.set(event, set);
  }

  once<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void {
    const wrapper: RealtimeEventHandler<T> = (payload) => {
      this.off(event, wrapper);
      handler(payload);
    };
    this.on(event, wrapper);
  }

  off<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void {
    this.listeners.get(event)?.delete(handler as RealtimeEventHandler);
  }

  emit<T = unknown>(event: string, payload: T): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    // Snapshot before iterating — a handler may call off()/once() during dispatch.
    for (const handler of [...set]) {
      handler(payload);
    }
  }

  /** Removes every listener for every event. Used on final disconnect/teardown. */
  removeAllListeners(): void {
    this.listeners.clear();
  }
}
