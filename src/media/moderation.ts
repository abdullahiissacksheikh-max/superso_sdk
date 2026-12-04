import { HttpClient } from '../client/index.js';
import { sessionParticipantPath } from './client.js';
import { withMediaErrors } from './errors.js';
import { IModerationModule } from './interfaces.js';
import { AssignRoleRequest, ModerationReasonRequest } from './requests.js';
import { MediaParticipant } from './types.js';

/** Host moderation actions (`service.ModerationActions`, URL segments). */
export const MEDIA_MODERATION_ACTIONS = [
  'approve-camera',
  'reject-camera',
  'revoke-camera',
  'approve-microphone',
  'reject-microphone',
  'revoke-microphone',
  'approve-screen',
  'reject-screen',
  'revoke-screen',
  'mute',
  'unmute',
  'force-mute',
  'clear-force-mute',
  'hide-video',
  'show-video',
  'pin',
  'unpin',
  'spotlight',
  'unspotlight',
  'approve-stage',
  'reject-stage',
  'invite-to-stage',
  'remove-from-stage',
  'promote',
  'demote',
  'assign-role',
  'kick',
  'ban',
] as const;

export type MediaModerationAction = (typeof MEDIA_MODERATION_ACTIONS)[number];

/**
 * ModerationModule — host moderation of a session participant:
 * `POST /media/sessions/:sessionId/participants/:participantId/<action>` (W, U, H).
 *
 * Requires an end-user access token (`superso.setAccessToken()`) whose user
 * is a privileged participant of the session (owner/host, teacher, co-host,
 * assistant teacher, moderator). Rank rules (contract §2): revoke-*, mute,
 * force-mute, hide-video, remove-from-stage, demote, assign-role, kick and
 * ban require the actor to strictly outrank the target and cannot target
 * yourself. Failures: `HostAuthorizationError` with code MEDIA_NOT_HOST,
 * MEDIA_INSUFFICIENT_RANK or MEDIA_MODERATION_DISABLED.
 *
 * Every action resolves with the updated participant and emits the matching
 * realtime event (with `actor_id`/`actor_type` and your `reason`).
 */
export class ModerationModule implements IModerationModule {
  constructor(private readonly client: HttpClient) {}

  private async act(sessionId: string, participantId: string, action: MediaModerationAction, body?: unknown): Promise<MediaParticipant> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<MediaParticipant>(sessionParticipantPath(sessionId, participantId, `/${action}`), body);
      return data;
    });
  }

  /** `POST …/approve-camera` — grants camera permission and approves a pending camera request. */
  approveCamera(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'approve-camera', request);
  }

  /** `POST …/reject-camera` — denies the pending camera request (MEDIA_REQUEST_NOT_FOUND if none). */
  rejectCamera(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'reject-camera', request);
  }

  /** `POST …/revoke-camera` — revokes camera permission (camera video is dropped by the SFU). */
  revokeCamera(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'revoke-camera', request);
  }

  /** `POST …/approve-microphone`. */
  approveMicrophone(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'approve-microphone', request);
  }

  /** `POST …/reject-microphone`. */
  rejectMicrophone(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'reject-microphone', request);
  }

  /** `POST …/revoke-microphone`. */
  revokeMicrophone(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'revoke-microphone', request);
  }

  /** `POST …/approve-screen` (voice rooms: MEDIA_INVALID_STATE). */
  approveScreen(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'approve-screen', request);
  }

  /** `POST …/reject-screen`. */
  rejectScreen(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'reject-screen', request);
  }

  /** `POST …/revoke-screen` — also stops an active screen share. */
  revokeScreen(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'revoke-screen', request);
  }

  /** `POST …/mute` — soft mute (the participant may unmute unless `allow_self_unmute` is off). */
  mute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'mute', request);
  }

  /** `POST …/unmute` — MEDIA_INVALID_STATE while force-muted (clear the force mute first). */
  unmute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'unmute', request);
  }

  /** `POST …/force-mute` — the participant cannot unmute until `clearForceMute`. */
  forceMute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'force-mute', request);
  }

  /** `POST …/clear-force-mute`. */
  clearForceMute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'clear-force-mute', request);
  }

  /** `POST …/hide-video`. */
  hideVideo(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'hide-video', request);
  }

  /** `POST …/show-video`. */
  showVideo(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'show-video', request);
  }

  /** `POST …/pin` — unpins every other participant. */
  pin(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'pin', request);
  }

  /** `POST …/unpin`. */
  unpin(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'unpin', request);
  }

  /** `POST …/spotlight`. */
  spotlight(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'spotlight', request);
  }

  /** `POST …/unspotlight`. */
  unspotlight(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'unspotlight', request);
  }

  /** `POST …/approve-stage` — approves a pending stage request (MEDIA_INVALID_STATE if none). */
  approveStageRequest(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'approve-stage', request);
  }

  /** `POST …/reject-stage`. */
  rejectStageRequest(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'reject-stage', request);
  }

  /** `POST …/invite-to-stage` — the participant answers with `permissions.acceptStageInvite/declineStageInvite`. */
  inviteToStage(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'invite-to-stage', request);
  }

  /** `POST …/remove-from-stage` — may close the participant's publisher connection (`MEDIA_PUBLISH_REVOKED`). */
  removeFromStage(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'remove-from-stage', request);
  }

  /** `POST …/promote` — puts the participant on stage as publisher. */
  promote(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'promote', request);
  }

  /** `POST …/demote` — back to viewer; may close the publisher connection (`MEDIA_PUBLISH_REVOKED`). */
  demote(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'demote', request);
  }

  /** `POST …/assign-role` — body `{role, reason?}`; `owner` and roles ≥ your own rank are refused. */
  assignRole(sessionId: string, participantId: string, request: AssignRoleRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'assign-role', request);
  }

  /** `POST …/kick` — removes the participant (`disconnect` MEDIA_KICKED; cannot rejoin this session). */
  kick(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'kick', request);
  }

  /** `POST …/ban` — sticky removal (`disconnect` MEDIA_BANNED; the same user can never rejoin this session). */
  ban(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant> {
    return this.act(sessionId, participantId, 'ban', request);
  }
}
