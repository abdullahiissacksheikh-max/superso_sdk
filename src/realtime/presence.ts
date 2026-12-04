import { ApiResponse } from '../types/index.js';
import { IPresenceModule, IRealtimeConnection, IRealtimeRestClient } from './interfaces.js';
import { PresenceSetFrame } from './protocol.js';
import { PresenceStatus, RealtimePresenceListResult } from './types.js';

/**
 * PresenceModule implements docs/realtime.md §9 (Presence Engine).
 * `setPresence()` and its status-specific shortcuts send the WebSocket
 * `presence` message and await the `presence_set` acknowledgement.
 * `getPresence()` has no WebSocket equivalent — it is documented only as
 * `GET /v1/realtime/presence/:channel` (§13) — so it delegates to the
 * shared REST client (client.ts) instead. Exposed at
 * `superso.realtime.presence` (and promoted onto the root `realtime`
 * object — see realtime.ts).
 */
export class PresenceModule implements IPresenceModule {
  constructor(
    private readonly connection: IRealtimeConnection,
    private readonly restClient: IRealtimeRestClient
  ) {}

  /** Sends `{"type":"presence","channel":...,"status":...,"data":...}` and waits for `presence_set`. */
  async setPresence(channel: string, status: PresenceStatus, metadata?: Record<string, unknown>): Promise<void> {
    await this.connection.sendAndAwait<PresenceSetFrame>({ type: 'presence', channel, status, data: metadata });
  }

  online(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.setPresence(channel, 'online', metadata);
  }

  away(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.setPresence(channel, 'away', metadata);
  }

  busy(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.setPresence(channel, 'busy', metadata);
  }

  invisible(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.setPresence(channel, 'invisible', metadata);
  }

  /** `GET /v1/realtime/presence/:channel` — the documented bulk presence read. */
  getPresence(channel: string): Promise<ApiResponse<RealtimePresenceListResult>> {
    return this.restClient.presence(channel);
  }
}
