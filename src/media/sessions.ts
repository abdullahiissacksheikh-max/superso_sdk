import { HttpClient } from '../client/index.js';
import { sessionParticipantPath, sessionPath, toMediaQuery } from './client.js';
import { withMediaErrors } from './errors.js';
import { ISessionsModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import {
  CreateSessionRequest,
  JoinOptions,
  JoinSessionRequest,
  ListParticipantsParams,
  ListSessionsParams,
  MediaPageParams,
  UpdateSessionRequest,
} from './requests.js';
import {
  JoinTokenResolution,
  ListParticipantsResult,
  ListSessionsResult,
  MediaJoinResult,
  SessionTimelineResult,
  SessionTracksResult,
} from './responses.js';
import { MediaParticipant, MediaSession } from './types.js';
import { validateCreateSessionRequest } from './validators.js';

/**
 * Shared implementation of `POST /sessions/:id/join` and
 * `POST /voice-rooms/:id/join`: sends the stored participant token to resume
 * (unless disabled) and stores the issued token for later self-service calls
 * and signaling.
 */
export async function joinAndStore(
  client: HttpClient,
  tokens: ParticipantTokenStore,
  path: string,
  sessionId: string,
  request: JoinSessionRequest | undefined,
  options: JoinOptions | undefined,
  context: 'default' | 'voice'
): Promise<MediaJoinResult> {
  const body: JoinSessionRequest = { ...(request ?? {}) };
  if (body.participant_token === undefined && options?.resume !== false) {
    const stored = tokens.validToken(sessionId);
    if (stored) body.participant_token = stored;
  }
  const result = await withMediaErrors(async () => {
    const { data } = await client.post<MediaJoinResult>(path, body);
    return data;
  }, context);
  tokens.set({
    sessionId,
    participantId: result.participant.id,
    token: result.participant_token,
    expiresAt: result.participant_token_expires_at,
    breakoutRoomId: result.breakout_room_id,
  });
  return result;
}

/**
 * SessionsModule — session lifecycle, admission and session-scoped reads.
 * SDK router `/v1/media/sessions…` (`api/routes.go`).
 *
 * Auth legend used in the method docs: R/W = read/write API key,
 * U = end-user access token required (`Authorization: Bearer`, set with
 * `superso.setAccessToken()`), H = caller must be a privileged participant
 * (owner/host, teacher, co-host, assistant teacher, moderator) of the session.
 */
export class SessionsModule implements ISessionsModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  /** `GET /media/sessions` (R) — paginated; filter by `status`, `voice_room`. */
  async list(params?: ListSessionsParams): Promise<ListSessionsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListSessionsResult>('/media/sessions', { query: toMediaQuery(params) });
      return data;
    });
  }

  /**
   * `POST /media/sessions` (W, U optional). With an end-user access token the
   * user becomes the owner (first host); a trusted server without one can pass
   * `host_user_id`.
   */
  async create(request: CreateSessionRequest): Promise<MediaSession> {
    validateCreateSessionRequest(request);
    return withMediaErrors(async () => {
      const { data } = await this.client.post<MediaSession>('/media/sessions', request);
      return data;
    });
  }

  /** `GET /media/sessions/by-join-token?join_token=` (R). */
  async resolveJoinToken(joinToken: string): Promise<JoinTokenResolution> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<JoinTokenResolution>('/media/sessions/by-join-token', {
        query: { join_token: joinToken },
      });
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId` (R). */
  async get(sessionId: string): Promise<MediaSession> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<MediaSession>(sessionPath(sessionId));
      return data;
    });
  }

  /** `PATCH /media/sessions/:sessionId` (W, U, H) — partial update. Emits `session_updated`. */
  async update(sessionId: string, request: UpdateSessionRequest): Promise<MediaSession> {
    return withMediaErrors(async () => {
      const { data } = await this.client.patch<MediaSession>(sessionPath(sessionId), request);
      return data;
    });
  }

  /**
   * `POST /media/sessions/:sessionId/start` (W). A session with an owner can
   * only be started by that owner or a privileged participant (end-user token
   * required); server-managed sessions by any write key.
   */
  async start(sessionId: string): Promise<MediaSession> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<MediaSession>(sessionPath(sessionId, '/start'));
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/end` (W, U, H). Closes every signaling socket of the session. */
  async end(sessionId: string): Promise<MediaSession> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<MediaSession>(sessionPath(sessionId, '/end'));
      return data;
    });
  }

  /** `DELETE /media/sessions/:sessionId` (W, U, H) — cancels the session; returns it with `status = "cancelled"`. */
  async delete(sessionId: string): Promise<MediaSession> {
    return withMediaErrors(async () => {
      const { data } = await this.client.delete<MediaSession>(sessionPath(sessionId));
      return data;
    });
  }

  /**
   * `POST /media/sessions/:sessionId/join` (W, U optional) — the single
   * admission gate. Returns the participant, a participant token (stored by
   * the SDK and used automatically afterwards), the admission outcome
   * (`admitted` | `waiting`), ICE servers and media constraints.
   */
  join(sessionId: string, request?: JoinSessionRequest, options?: JoinOptions): Promise<MediaJoinResult> {
    return joinAndStore(this.client, this.tokens, sessionPath(sessionId, '/join'), sessionId, request, options, 'default');
  }

  /** `GET /media/sessions/:sessionId/participants` (R) — paginated; filters `status`, `publishers_only`, `is_publisher`, `voice_role`. */
  async participants(sessionId: string, params?: ListParticipantsParams): Promise<ListParticipantsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListParticipantsResult>(sessionPath(sessionId, '/participants'), {
        query: toMediaQuery(params),
      });
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/participants/:participantId` (R). */
  async getParticipant(sessionId: string, participantId: string): Promise<MediaParticipant> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<MediaParticipant>(sessionParticipantPath(sessionId, participantId));
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/timeline` (R) — paginated (default limit 200). */
  async timeline(sessionId: string, params?: MediaPageParams): Promise<SessionTimelineResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<SessionTimelineResult>(sessionPath(sessionId, '/timeline'), {
        query: toMediaQuery(params),
      });
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/tracks` (R) — paginated. */
  async tracks(sessionId: string, params?: MediaPageParams): Promise<SessionTracksResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<SessionTracksResult>(sessionPath(sessionId, '/tracks'), {
        query: toMediaQuery(params),
      });
      return data;
    });
  }
}
