import { HttpClient } from '../client/index.js';
import { seg, sessionParticipantPath, toMediaQuery } from './client.js';
import { withMediaErrors } from './errors.js';
import { IParticipantsModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { ListParticipantsParams, MediaStateRequest, ParticipantCallOptions } from './requests.js';
import { ListParticipantsResult } from './responses.js';
import { MediaParticipant, MediaParticipantDetail } from './types.js';

/**
 * ParticipantsModule — project-wide participant reads plus the
 * participant's own lifecycle calls (leave, media state).
 *
 * Self-service calls (P) need participant proof: the participant token the
 * SDK stored from `sessions.join()` (sent as `X-Media-Participant-Token`) or
 * the end-user access token of the participant's own user. Otherwise the
 * server answers `403 MEDIA_PARTICIPANT_MISMATCH`.
 *
 * Host moderation (kick, ban, mute, …) lives on `media.moderation`.
 */
export class ParticipantsModule implements IParticipantsModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  /** `GET /media/participants` (R) — every participant of the project, paginated; filters as on session lists. */
  async list(params?: ListParticipantsParams): Promise<ListParticipantsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListParticipantsResult>('/media/participants', { query: toMediaQuery(params) });
      return data;
    });
  }

  /** `GET /media/participants/:participantId` (R) — `{participant, tracks}`. */
  async get(participantId: string): Promise<MediaParticipantDetail> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<MediaParticipantDetail>(`/media/participants/${seg(participantId)}`);
      return data;
    });
  }

  /**
   * `POST /media/sessions/:sessionId/participants/:participantId/leave` (W, P)
   * — immediate, explicit leave: closes every signaling connection of the
   * participant (`disconnect` code `MEDIA_LEFT`) and records the leave.
   */
  async leave(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<void> {
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.tokenFor(sessionId, participantId));
    await withMediaErrors(async () => {
      await this.client.post<null>(sessionParticipantPath(sessionId, participantId, '/leave'), undefined, { headers });
    });
  }

  /**
   * `PATCH /media/sessions/:sessionId/participants/:participantId/media-state`
   * (W, P) — report the client's camera/microphone/screen state. Enabling a
   * source the server policy forbids fails with `403 MEDIA_FORBIDDEN`;
   * enabling the microphone while muted (and allowed) self-unmutes.
   */
  async updateMediaState(
    sessionId: string,
    participantId: string,
    request: MediaStateRequest,
    options?: ParticipantCallOptions
  ): Promise<MediaParticipant> {
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.tokenFor(sessionId, participantId));
    return withMediaErrors(async () => {
      const { data } = await this.client.patch<MediaParticipant>(
        sessionParticipantPath(sessionId, participantId, '/media-state'),
        request,
        { headers }
      );
      return data;
    });
  }
}
