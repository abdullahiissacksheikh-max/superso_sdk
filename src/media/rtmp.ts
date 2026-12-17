import type { ParticipantTokenStore } from './participant-tokens.js';
import { HttpClient } from '../client/index.js';
import { RtmpSourceResponse } from './responses.js';

export interface CreateRtmpSourceBody {
  name: string;
}

/**
 * RtmpModule — F12 external RTMP ingest source management.
 *
 * Manages ingest source registrations. The actual RTMP server is external;
 * this module handles the API layer: stream key generation and state tracking.
 */
export class RtmpModule {
  constructor(private readonly client: HttpClient, private readonly tokens?: ParticipantTokenStore) {}

  /**
   * `POST /media/sessions/:sessionId/rtmp-sources` (W, host required)
   *
   * Creates a new RTMP ingest source. The response includes `stream_key` only
   * on creation; store it immediately as it will never be shown again.
   */
  async create(sessionId: string, body: CreateRtmpSourceBody): Promise<RtmpSourceResponse> {
    const { data } = await this.client.post<RtmpSourceResponse>(
      `/media/sessions/${sessionId}/rtmp-sources`,
      body,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `GET /media/sessions/:sessionId/rtmp-sources` (R)
   *
   * Lists all RTMP sources for the session. `stream_key` is never included.
   */
  async list(sessionId: string): Promise<RtmpSourceResponse[]> {
    const { data } = await this.client.get<RtmpSourceResponse[]>(
      `/media/sessions/${sessionId}/rtmp-sources`,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `POST /media/sessions/:sessionId/rtmp-sources/:sourceId/regenerate-key` (W, host required)
   *
   * Replaces the stream key for an idle source. Returns the new `stream_key`.
   */
  async regenerateKey(sessionId: string, sourceId: string): Promise<RtmpSourceResponse> {
    const { data } = await this.client.post<RtmpSourceResponse>(
      `/media/sessions/${sessionId}/rtmp-sources/${sourceId}/regenerate-key`,
      {},
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `DELETE /media/sessions/:sessionId/rtmp-sources/:sourceId` (W, host required)
   *
   * Deletes an RTMP source. Returns 204 on success.
   */
  async delete(sessionId: string, sourceId: string): Promise<void> {
    await this.client.delete(
      `/media/sessions/${sessionId}/rtmp-sources/${sourceId}`,
      undefined,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
  }
}
