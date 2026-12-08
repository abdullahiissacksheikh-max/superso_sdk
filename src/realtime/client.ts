import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { withRealtimeRestErrors } from './errors.js';
import { IRealtimeRestClient } from './interfaces.js';
import { RealtimePresenceListResult, RealtimePublishRequest, RealtimePublishResult } from './types.js';

/**
 * RealtimeRestClient implements docs/realtime.md §13 (REST API Reference —
 * SDK): the REST alternative to the WebSocket connection, "for clients
 * that cannot maintain a persistent connection." Every call routes through
 * the shared `HttpClient` — no endpoint URL is ever built outside this
 * file. Exposed at `superso.realtime.rest`.
 */
export class RealtimeRestClient implements IRealtimeRestClient {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/realtime/publish` */
  publish(body: RealtimePublishRequest): Promise<ApiResponse<RealtimePublishResult>> {
    return withRealtimeRestErrors(() => this.client.post<RealtimePublishResult>('/realtime/publish', body));
  }

  /** `POST /v1/realtime/broadcast` — documented as an identical alias of `/publish`. */
  broadcast(body: RealtimePublishRequest): Promise<ApiResponse<RealtimePublishResult>> {
    return withRealtimeRestErrors(() => this.client.post<RealtimePublishResult>('/realtime/broadcast', body));
  }

  /** `GET /v1/realtime/presence/:channel` — `:channel` is URL-encoded, matching the documented example. */
  presence(channel: string): Promise<ApiResponse<RealtimePresenceListResult>> {
    return withRealtimeRestErrors(() =>
      this.client.get<RealtimePresenceListResult>(`/realtime/presence/${encodeSegment(channel)}`)
    );
  }
}
