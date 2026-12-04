import { IBroadcastModule, IRealtimeConnection } from './interfaces.js';
import { PublishedFrame } from './protocol.js';

/**
 * BroadcastModule implements docs/realtime.md §10 (Broadcast Engine) over
 * the WebSocket transport: sends `{"type":"publish", channel, event, data}`
 * and awaits the `published` acknowledgement. `broadcast()` and `send()`
 * are aliases of `publish()` — docs/realtime.md §13 explicitly documents
 * `POST /v1/realtime/broadcast` as "Alias for /publish. Identical
 * behavior. Included for SDK ergonomics," and this module mirrors that
 * same aliasing at the WebSocket layer so `publish`, `broadcast`, and
 * `send` are simply three names for one implementation — never three
 * separate protocol paths. Exposed at `superso.realtime.broadcast` (and
 * promoted onto the root `realtime` object — see realtime.ts).
 */
export class BroadcastModule implements IBroadcastModule {
  constructor(private readonly connection: IRealtimeConnection) {}

  async publish(channel: string, event: string, data?: unknown): Promise<void> {
    await this.connection.sendAndAwait<PublishedFrame>({ type: 'publish', channel, event, data });
  }

  broadcast(channel: string, event: string, data?: unknown): Promise<void> {
    return this.publish(channel, event, data);
  }

  send(channel: string, event: string, data?: unknown): Promise<void> {
    return this.publish(channel, event, data);
  }
}
