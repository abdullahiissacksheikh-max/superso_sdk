import { HttpClient } from '../client/index.js';
import { seg, toMediaQuery, voiceRoomPath } from './client.js';
import { withMediaErrors } from './errors.js';
import { IVoiceRoomsModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import {
  CreateVoiceRoomRequest,
  JoinOptions,
  JoinSessionRequest,
  ListParticipantsParams,
  ListVoiceRoomsParams,
  ParticipantCallOptions,
  UpdateVoiceRoomRequest,
} from './requests.js';
import { ListParticipantsResult, ListVoiceRoomsResult, MediaJoinResult } from './responses.js';
import { joinAndStore } from './sessions.js';
import { MediaParticipant, VoiceRoom } from './types.js';
import { validateCreateVoiceRoomRequest } from './validators.js';

/** Participant voice actions (`service.VoiceSelfActions`). */
export const MEDIA_VOICE_SELF_ACTIONS = ['raise-hand', 'lower-hand'] as const;
/** Host voice actions (`service.VoiceHostActions`). */
export const MEDIA_VOICE_HOST_ACTIONS = [
  'promote',
  'demote',
  'mute',
  'unmute',
  'accept-hand',
  'reject-hand',
  'add-moderator',
  'remove-moderator',
] as const;

export type MediaVoiceAction = (typeof MEDIA_VOICE_SELF_ACTIONS)[number] | (typeof MEDIA_VOICE_HOST_ACTIONS)[number];

/**
 * VoiceRoomsModule — `/media/voice-rooms…`. A voice room is an audio session
 * with `voice_room = true`; its id is a session id (the same participant
 * token, realtime channel `media.<roomId>` and signaling apply).
 *
 * Auth: R/W API key; host actions additionally need an end-user access token
 * of a privileged participant (U, H); raise/lower hand need participant proof
 * (P — stored participant token or the participant's own end-user token).
 */
export class VoiceRoomsModule implements IVoiceRoomsModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  /** `GET /media/voice-rooms` (R) — paginated; filter `status`. */
  async list(params?: ListVoiceRoomsParams): Promise<ListVoiceRoomsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListVoiceRoomsResult>('/media/voice-rooms', { query: toMediaQuery(params) });
      return data;
    }, 'voice');
  }

  /** `POST /media/voice-rooms` (W, U optional — with a user token that user becomes the host). */
  async create(request: CreateVoiceRoomRequest): Promise<VoiceRoom> {
    validateCreateVoiceRoomRequest(request);
    return withMediaErrors(async () => {
      const { data } = await this.client.post<VoiceRoom>('/media/voice-rooms', request);
      return data;
    }, 'voice');
  }

  /** `GET /media/voice-rooms/:roomId` (R). */
  async get(roomId: string): Promise<VoiceRoom> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<VoiceRoom>(voiceRoomPath(roomId));
      return data;
    }, 'voice');
  }

  /** `PATCH /media/voice-rooms/:roomId` (W, U, H) — partial update. Emits `voice_room.updated`. */
  async update(roomId: string, request: UpdateVoiceRoomRequest): Promise<VoiceRoom> {
    return withMediaErrors(async () => {
      const { data } = await this.client.patch<VoiceRoom>(voiceRoomPath(roomId), request);
      return data;
    }, 'voice');
  }

  /** `POST /media/voice-rooms/:roomId/start` (W; owner/privileged user when the room has an owner). */
  async start(roomId: string): Promise<VoiceRoom> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<VoiceRoom>(voiceRoomPath(roomId, '/start'));
      return data;
    }, 'voice');
  }

  /** `POST /media/voice-rooms/:roomId/end` (W, U, H). */
  async end(roomId: string): Promise<VoiceRoom> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<VoiceRoom>(voiceRoomPath(roomId, '/end'));
      return data;
    }, 'voice');
  }

  /** `POST /media/voice-rooms/:roomId/transfer-host` (W, U, H — owner rank) — body `{participant_id}`. */
  async transferHost(roomId: string, participantId: string): Promise<MediaParticipant> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<MediaParticipant>(voiceRoomPath(roomId, '/transfer-host'), { participant_id: participantId });
      return data;
    }, 'voice');
  }

  /** `POST /media/voice-rooms/:roomId/join` (W, U optional) — same admission gate as `sessions.join()`; stores the participant token. */
  join(roomId: string, request?: JoinSessionRequest, options?: JoinOptions): Promise<MediaJoinResult> {
    return joinAndStore(this.client, this.tokens, voiceRoomPath(roomId, '/join'), roomId, request, options, 'voice');
  }

  /** `GET /media/voice-rooms/:roomId/participants` (R) — paginated; filters incl. `voice_role`. */
  async participants(roomId: string, params?: ListParticipantsParams): Promise<ListParticipantsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListParticipantsResult>(voiceRoomPath(roomId, '/participants'), {
        query: toMediaQuery(params),
      });
      return data;
    }, 'voice');
  }

  private async action(roomId: string, participantId: string, action: MediaVoiceAction, headers?: Record<string, string>): Promise<MediaParticipant> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<MediaParticipant>(
        voiceRoomPath(roomId, `/participants/${seg(participantId)}/${action}`),
        undefined,
        headers ? { headers } : undefined
      );
      return data;
    }, 'voice');
  }

  private selfHeaders(roomId: string, participantId: string, options?: ParticipantCallOptions): Record<string, string> | undefined {
    return this.tokens.headers(options?.participantToken ?? this.tokens.tokenFor(roomId, participantId));
  }

  /** `POST …/participants/:participantId/raise-hand` (W, P). */
  raiseHand(roomId: string, participantId: string, options?: ParticipantCallOptions): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'raise-hand', this.selfHeaders(roomId, participantId, options));
  }

  /** `POST …/participants/:participantId/lower-hand` (W, P). */
  lowerHand(roomId: string, participantId: string, options?: ParticipantCallOptions): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'lower-hand', this.selfHeaders(roomId, participantId, options));
  }

  /** `POST …/participants/:participantId/promote` (W, U, H) — listener → speaker. */
  promote(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'promote');
  }

  /** `POST …/participants/:participantId/demote` (W, U, H) — speaker → listener (publisher connection closed with MEDIA_PUBLISH_REVOKED). */
  demote(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'demote');
  }

  /** `POST …/participants/:participantId/mute` (W, U, H). */
  mute(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'mute');
  }

  /** `POST …/participants/:participantId/unmute` (W, U, H). */
  unmute(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'unmute');
  }

  /** `POST …/participants/:participantId/accept-hand` (W, U, H) — raised hand → speaker. */
  acceptHand(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'accept-hand');
  }

  /** `POST …/participants/:participantId/reject-hand` (W, U, H). */
  rejectHand(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'reject-hand');
  }

  /** `POST …/participants/:participantId/add-moderator` (W, U, H — host only). */
  addModerator(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'add-moderator');
  }

  /** `POST …/participants/:participantId/remove-moderator` (W, U, H — host only). */
  removeModerator(roomId: string, participantId: string): Promise<MediaParticipant> {
    return this.action(roomId, participantId, 'remove-moderator');
  }
}
