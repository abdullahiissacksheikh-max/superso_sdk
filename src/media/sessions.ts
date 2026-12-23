import { HttpClient } from '../client/index.js';
import { seg, sessionParticipantPath, sessionPath, toMediaQuery } from './client.js';
import { withMediaErrors } from './errors.js';
import { ISessionsModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import {
  CreateJobRequest,
  CreateSessionRequest,
  IssueViewerLeaseRequest,
  JoinOptions,
  JoinSessionRequest,
  ListParticipantsParams,
  ListSessionsParams,
  MediaPageParams,
  SetConsentRequest,
  UpdateSessionRequest,
} from './requests.js';
import {
  JoinTokenResolution,
  ListParticipantsResult,
  ListSessionsResult,
  MediaJoinResult,
  ProcessingJob,
  RecordingConsent,
  SessionPlacementResult,
  SessionTimelineResult,
  SessionTracksResult,
  ViewerLease,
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

  // ── F08 Placement ─────────────────────────────────────────────────────────

  /** `GET /media/sessions/:sessionId/placement` (R) — current SFU node placement. */
  async getPlacement(sessionId: string): Promise<SessionPlacementResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<SessionPlacementResult>(sessionPath(sessionId, '/placement'));
      return data;
    });
  }

  // ── F09 Recording consent ─────────────────────────────────────────────────

  /** `PUT /media/sessions/:sessionId/consent` (W) — set recording consent. */
  async setConsent(sessionId: string, body: SetConsentRequest): Promise<RecordingConsent> {
    return withMediaErrors(async () => {
      const { data } = await this.client.put<RecordingConsent>(sessionPath(sessionId, '/consent'), body, { headers: this.tokens.headers(this.tokens.validToken(sessionId)) });
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/consent` (R) — get consent for a participant. */
  async getConsent(sessionId: string, participantId?: string): Promise<RecordingConsent> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<RecordingConsent>(sessionPath(sessionId, '/consent'), {
        headers: this.tokens.headers(this.tokens.validToken(sessionId)),
        query: participantId ? { participant_id: participantId } : undefined,
      });
      return data;
    });
  }

  // ── F09 Processing jobs ───────────────────────────────────────────────────

  /** `POST /media/sessions/:sessionId/jobs` (W) — create a processing job. */
  async createJob(sessionId: string, body: CreateJobRequest): Promise<ProcessingJob> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<ProcessingJob>(sessionPath(sessionId, '/jobs'), body);
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/jobs` (R) — list processing jobs. */
  async listJobs(sessionId: string, state?: string): Promise<ProcessingJob[]> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ProcessingJob[]>(sessionPath(sessionId, '/jobs'), {
        query: state ? { state } : undefined,
      });
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/jobs/:jobId` (R) — get a single job. */
  async getJob(sessionId: string, jobId: string): Promise<ProcessingJob> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ProcessingJob>(sessionPath(sessionId, `/jobs/${jobId}`));
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/jobs/:jobId/cancel` (W) — cancel a job. */
  async cancelJob(sessionId: string, jobId: string): Promise<ProcessingJob> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<ProcessingJob>(sessionPath(sessionId, `/jobs/${jobId}/cancel`), {});
      return data;
    });
  }

  /** `DELETE /media/sessions/:sessionId/jobs/:jobId` (D) — tombstone a terminal job. */
  async deleteJob(sessionId: string, jobId: string): Promise<void> {
    return withMediaErrors(async () => {
      await this.client.delete(sessionPath(sessionId, `/jobs/${jobId}`));
    });
  }

  // ── Server-side recording ──────────────────────────────────────────────

  /**
   * `POST /media/sessions/:sessionId/recording/start` (W, host or trusted server)
   *
   * Captures participants who have each granted consent with `setConsent`.
   */
  async startRecording(sessionId: string, breakoutRoomId?: string): Promise<void> {
    return withMediaErrors(async () => {
      await this.client.post(sessionPath(sessionId, '/recording/start'), {}, {
        headers: this.tokens.headers(this.tokens.validToken(sessionId)),
        query: breakoutRoomId ? { breakout_room_id: breakoutRoomId } : undefined,
      });
    });
  }
  async pauseRecording(sessionId: string, breakoutRoomId?: string): Promise<void> {
    return withMediaErrors(async () => {
      await this.client.post(sessionPath(sessionId, '/recording/pause'), {}, {
        headers: this.tokens.headers(this.tokens.validToken(sessionId)),
        query: breakoutRoomId ? { breakout_room_id: breakoutRoomId } : undefined,
      });
    });
  }
  async resumeRecording(sessionId: string, breakoutRoomId?: string): Promise<void> {
    return withMediaErrors(async () => {
      await this.client.post(sessionPath(sessionId, '/recording/resume'), {}, {
        headers: this.tokens.headers(this.tokens.validToken(sessionId)),
        query: breakoutRoomId ? { breakout_room_id: breakoutRoomId } : undefined,
      });
    });
  }

  /**
   * `POST /media/sessions/:sessionId/recording/stop` (W, host or trusted server)
   *
   * Returns the job that composites the recording; play it with a lease for
   * its `job_id` once the job is done.
   */
  async stopRecording(sessionId: string, breakoutRoomId?: string): Promise<ProcessingJob> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<ProcessingJob>(sessionPath(sessionId, '/recording/stop'), {}, {
        headers: this.tokens.headers(this.tokens.validToken(sessionId)),
        query: breakoutRoomId ? { breakout_room_id: breakoutRoomId } : undefined,
      });
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/recording` (R) — whether the session is being recorded. */
  async recordingStatus(sessionId: string, breakoutRoomId?: string): Promise<{ recording: boolean; paused: boolean; partial: boolean }> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<{ recording: boolean; paused: boolean; partial: boolean }>(sessionPath(sessionId, '/recording'), {
        headers: this.tokens.headers(this.tokens.validToken(sessionId)),
        query: breakoutRoomId ? { breakout_room_id: breakoutRoomId } : undefined,
      });
      return data;
    });
  }

  // ── F10 Viewer leases ─────────────────────────────────────────────────────

  /**
   * `POST /media/sessions/:sessionId/leases` (W) — issue a viewer lease.
   *
   * A recording lease (`job_id`) needs a trusted server key or a current
   * participant: the signed-in user, or the participant token stored by
   * `join()`, which is sent automatically (override with `participantToken`).
   */
  async issueViewerLease(
    sessionId: string,
    body: IssueViewerLeaseRequest,
    options?: { participantToken?: string }
  ): Promise<ViewerLease> {
    return withMediaErrors(async () => {
      const token = options?.participantToken ?? this.tokens.validToken(sessionId);
      const { data } = await this.client.post<ViewerLease>(sessionPath(sessionId, '/leases'), body, {
        headers: this.tokens.headers(token),
      });
      return data;
    });
  }

  /** `POST /media/leases/:leaseToken/renew` (W) — renew a viewer lease. */
  async renewViewerLease(leaseToken: string): Promise<ViewerLease> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<ViewerLease>(`/media/leases/${leaseToken}/renew`, {});
      return data;
    });
  }

  /** `POST /media/leases/:leaseToken/revoke` (W) — revoke a viewer lease. */
  async revokeViewerLease(leaseToken: string): Promise<void> {
    return withMediaErrors(async () => {
      await this.client.post(`/media/leases/${leaseToken}/revoke`, {});
    });
  }

  /** Private JPEG for a completed video recording under the same lease. */
  thumbnailUrl(leaseToken: string): string {
    return this.playbackUrl(leaseToken) + '?thumbnail=1';
  }

  /** Authorized live HLS master playlist for a jobless viewer lease. */
  livePlaybackUrl(leaseToken: string): string {
    return this.playbackUrl(leaseToken) + '?live=master';
  }

  /**
   * URL a media player opens to play a recording lease. It needs no API key:
   * the lease token is the authorization, so treat the URL as a secret until
   * the lease expires.
   */
  playbackUrl(leaseToken: string): string {
    return this.client.resolveUrl(`/media/leases/${seg(leaseToken)}/stream`);
  }

  /**
   * `GET /media/leases/:leaseToken/stream` — returns the lease metadata of a
   * live-session lease. For a recording, give `playbackUrl()` to a player: the
   * response is a playlist or a redirect, not lease metadata.
   */
  async streamDelivery(leaseToken: string): Promise<ViewerLease> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ViewerLease>(`/media/leases/${leaseToken}/stream`);
      return data;
    });
  }
}
