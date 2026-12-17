import { HttpClient } from '../client/index.js';
import { sessionParticipantPath, sessionPath, toMediaQuery } from './client.js';
import { withMediaErrors } from './errors.js';
import { IPermissionsModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { CancelPermissionRequestRequest, MediaPageParams, ParticipantCallOptions, SelfServiceRequest } from './requests.js';
import { ListPermissionRequestsResult, PermissionAuditResult, SelfServiceResult } from './responses.js';
import { validateCancelPermissionRequestRequest } from './validators.js';

/** Participant self-service actions (`service.SelfActions`, URL segments). */
export const MEDIA_SELF_ACTIONS = [
  'request-stage',
  'cancel-stage-request',
  'accept-stage-invite',
  'decline-stage-invite',
  'request-camera',
  'request-microphone',
  'request-screen',
  'cancel-request',
  'stop-screen-share',
  // F05 opt-in succession
  'accept-succession',
  'decline-succession',
  // F06 calling lifecycle
  'accept-call',
  'decline-call',
] as const;

export type MediaSelfAction = (typeof MEDIA_SELF_ACTIONS)[number];

/**
 * PermissionsModule — the Permission Engine.
 *
 * Participant self-service (W, P): `POST /media/sessions/:sessionId/participants/:participantId/<action>`.
 * The caller must prove it IS that participant: the SDK sends the stored
 * participant token as `X-Media-Participant-Token` (see
 * `media.participantTokens`), or the end-user access token of the
 * participant's user is used. Every action resolves with
 * `{participant, request?}`.
 *
 * Host reads (R, U, H): pending requests and the permission audit trail.
 * The host's approve/reject/revoke side is on `media.moderation`.
 */
export class PermissionsModule implements IPermissionsModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  private async self(
    sessionId: string,
    participantId: string,
    action: MediaSelfAction,
    body: unknown,
    options: ParticipantCallOptions | undefined
  ): Promise<SelfServiceResult> {
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.tokenFor(sessionId, participantId));
    return withMediaErrors(async () => {
      const { data } = await this.client.post<SelfServiceResult>(sessionParticipantPath(sessionId, participantId, `/${action}`), body, {
        headers,
      });
      return data;
    });
  }

  /** `POST …/request-stage` (W, P) — ask to go on stage (`participant_state → requested`). */
  requestStage(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'request-stage', request, options);
  }

  /** `POST …/cancel-stage-request` (W, P). */
  cancelStageRequest(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'cancel-stage-request', undefined, options);
  }

  /** `POST …/accept-stage-invite` (W, P) — accept a host's `invite-to-stage` (`→ publisher`). */
  acceptStageInvite(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'accept-stage-invite', undefined, options);
  }

  /** `POST …/decline-stage-invite` (W, P). */
  declineStageInvite(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'decline-stage-invite', undefined, options);
  }

  /** `POST …/request-camera` (W, P). */
  requestCamera(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'request-camera', request, options);
  }

  /** `POST …/request-microphone` (W, P). */
  requestMicrophone(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'request-microphone', request, options);
  }

  /** `POST …/request-screen` (W, P) — voice rooms refuse with MEDIA_INVALID_STATE (audio-only). */
  requestScreen(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'request-screen', request, options);
  }

  /** `POST …/cancel-request` (W, P) — cancel the pending request of `request_type`. */
  cancelRequest(
    sessionId: string,
    participantId: string,
    request: CancelPermissionRequestRequest,
    options?: ParticipantCallOptions
  ): Promise<SelfServiceResult> {
    validateCancelPermissionRequestRequest(request);
    return this.self(sessionId, participantId, 'cancel-request', request, options);
  }

  /** `POST …/stop-screen-share` (W, P). */
  stopScreenShare(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'stop-screen-share', undefined, options);
  }

  /**
   * `POST …/accept-succession` (W, P) — accept a host-succession offer (F05).
   * Returns 409 when no offer is pending for this participant.
   */
  acceptSuccession(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'accept-succession', undefined, options);
  }

  /**
   * `POST …/decline-succession` (W, P) — decline a host-succession offer (F05).
   * Returns 409 when no offer is pending for this participant.
   */
  declineSuccession(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'decline-succession', undefined, options);
  }

  // ── F06 calling lifecycle ─────────────────────────────────────────────────

  /**
   * `POST …/accept-call` (W, P) — accept the pending ring invite directed at
   * this participant (F06 calling lifecycle).
   */
  async acceptCall(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'accept-call', undefined, options);
  }

  /**
   * `POST …/decline-call` (W, P) — decline the pending ring invite directed at
   * this participant (F06 calling lifecycle).
   */
  async declineCall(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.self(sessionId, participantId, 'decline-call', undefined, options);
  }

  /** `GET /media/sessions/:sessionId/permission-requests` (R, U, H) — pending requests. */
  async listRequests(sessionId: string): Promise<ListPermissionRequestsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListPermissionRequestsResult>(sessionPath(sessionId, '/permission-requests'));
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/permission-audit` (R, U, H) — paginated permission audit trail. */
  async audit(sessionId: string, params?: MediaPageParams): Promise<PermissionAuditResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<PermissionAuditResult>(sessionPath(sessionId, '/permission-audit'), {
        query: toMediaQuery(params),
      });
      return data;
    });
  }
}
