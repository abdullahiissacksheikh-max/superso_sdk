import {
  AssignRoleRequest,
  BreakoutRoomRequest,
  CancelPermissionRequestRequest,
  CreateSessionRequest,
  CreateVoiceRoomRequest,
  JoinOptions,
  JoinSessionRequest,
  JoinSpeakerQueueOptions,
  ListParticipantsParams,
  ListSessionsParams,
  ListVoiceRoomsParams,
  MediaPageParams,
  MediaStateRequest,
  ModerationReasonRequest,
  ParticipantCallOptions,
  PromoteSpeakerRequest,
  SelfServiceRequest,
  TelemetryPayload,
  UpdateMediaSettingsRequest,
  UpdateSessionRequest,
  UpdateVoiceRoomRequest,
  WaitingRoomDecisionRequest,
} from './requests.js';
import {
  ActiveSpeakersResult,
  AdmitAllResult,
  AttendanceEventsResult,
  AttendanceSummaryResult,
  CloseAllBreakoutRoomsResult,
  DailyUsageResult,
  JoinTokenResolution,
  ListBreakoutRoomsResult,
  ListParticipantsResult,
  ListPermissionRequestsResult,
  ListSessionsResult,
  ListVoiceRoomsResult,
  MediaJoinResult,
  PermissionAuditResult,
  SelfServiceResult,
  SessionTimelineResult,
  SessionTracksResult,
  SpeakerQueueResult,
  WaitingRoomQueue,
} from './responses.js';
import {
  BreakoutRoomParticipant,
  BreakoutRoomWithParticipants,
  CapabilitiesResponse,
  ConnectionQuality,
  MediaOverview,
  MediaParticipant,
  MediaParticipantDetail,
  MediaSession,
  MediaSettings,
  SpeakerQueueEntry,
  VoiceRoom,
  WaitingRoomEntry,
} from './types.js';

/**
 * Public contracts of every Media REST submodule (v0.4.0). Each method maps
 * to exactly one route of `backend/internal/modules/media/api/routes.go`
 * (SDK router `/v1/media`). Auth letters: R/W/D = API key scope, U = end-user
 * access token, H = privileged participant, P = participant proof.
 */

/** `/media/sessions…` — lifecycle, admission and session-scoped reads. */
export interface ISessionsModule {
  list(params?: ListSessionsParams): Promise<ListSessionsResult>;
  create(request: CreateSessionRequest): Promise<MediaSession>;
  resolveJoinToken(joinToken: string): Promise<JoinTokenResolution>;
  get(sessionId: string): Promise<MediaSession>;
  update(sessionId: string, request: UpdateSessionRequest): Promise<MediaSession>;
  start(sessionId: string): Promise<MediaSession>;
  end(sessionId: string): Promise<MediaSession>;
  delete(sessionId: string): Promise<MediaSession>;
  join(sessionId: string, request?: JoinSessionRequest, options?: JoinOptions): Promise<MediaJoinResult>;
  participants(sessionId: string, params?: ListParticipantsParams): Promise<ListParticipantsResult>;
  getParticipant(sessionId: string, participantId: string): Promise<MediaParticipant>;
  timeline(sessionId: string, params?: MediaPageParams): Promise<SessionTimelineResult>;
  tracks(sessionId: string, params?: MediaPageParams): Promise<SessionTracksResult>;
}

/** Project-wide participant reads + the participant's own leave / media-state. */
export interface IParticipantsModule {
  list(params?: ListParticipantsParams): Promise<ListParticipantsResult>;
  get(participantId: string): Promise<MediaParticipantDetail>;
  leave(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<void>;
  updateMediaState(
    sessionId: string,
    participantId: string,
    request: MediaStateRequest,
    options?: ParticipantCallOptions
  ): Promise<MediaParticipant>;
}

/** `/media/voice-rooms…`. */
export interface IVoiceRoomsModule {
  list(params?: ListVoiceRoomsParams): Promise<ListVoiceRoomsResult>;
  create(request: CreateVoiceRoomRequest): Promise<VoiceRoom>;
  get(roomId: string): Promise<VoiceRoom>;
  update(roomId: string, request: UpdateVoiceRoomRequest): Promise<VoiceRoom>;
  start(roomId: string): Promise<VoiceRoom>;
  end(roomId: string): Promise<VoiceRoom>;
  transferHost(roomId: string, participantId: string): Promise<MediaParticipant>;
  join(roomId: string, request?: JoinSessionRequest, options?: JoinOptions): Promise<MediaJoinResult>;
  participants(roomId: string, params?: ListParticipantsParams): Promise<ListParticipantsResult>;
  raiseHand(roomId: string, participantId: string, options?: ParticipantCallOptions): Promise<MediaParticipant>;
  lowerHand(roomId: string, participantId: string, options?: ParticipantCallOptions): Promise<MediaParticipant>;
  promote(roomId: string, participantId: string): Promise<MediaParticipant>;
  demote(roomId: string, participantId: string): Promise<MediaParticipant>;
  mute(roomId: string, participantId: string): Promise<MediaParticipant>;
  unmute(roomId: string, participantId: string): Promise<MediaParticipant>;
  acceptHand(roomId: string, participantId: string): Promise<MediaParticipant>;
  rejectHand(roomId: string, participantId: string): Promise<MediaParticipant>;
  addModerator(roomId: string, participantId: string): Promise<MediaParticipant>;
  removeModerator(roomId: string, participantId: string): Promise<MediaParticipant>;
}

/** `PATCH /media/participants/:participantId/telemetry`. */
export interface ITelemetryModule {
  push(participantId: string, payload: TelemetryPayload, options?: ParticipantCallOptions): Promise<MediaParticipant | null>;
  connectionQuality(participant: MediaParticipant): ConnectionQuality;
}

/** `GET /media/usage`. */
export interface IUsageModule {
  get(days?: number): Promise<DailyUsageResult>;
}

/** `GET /media/overview`. */
export interface IMediaAnalyticsModule {
  overview(): Promise<MediaOverview>;
}

/** `GET` / `PUT /media/settings` and `GET /media/capabilities` (update requires a delete-scope server key). */
export interface ISettingsModule {
  get(): Promise<MediaSettings>;
  update(request: UpdateMediaSettingsRequest): Promise<MediaSettings>;
  /** `GET /media/capabilities` (R) — project capability profile (F04). */
  getCapabilities(): Promise<CapabilitiesResponse>;
}

/** Host moderation — `POST /media/sessions/:sessionId/participants/:participantId/<action>` (W, U, H). */
export interface IModerationModule {
  approveCamera(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  rejectCamera(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  revokeCamera(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  approveMicrophone(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  rejectMicrophone(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  revokeMicrophone(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  approveScreen(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  rejectScreen(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  revokeScreen(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  mute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  unmute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  forceMute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  clearForceMute(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  hideVideo(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  showVideo(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  pin(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  unpin(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  spotlight(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  unspotlight(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  approveStageRequest(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  rejectStageRequest(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  inviteToStage(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  removeFromStage(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  promote(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  demote(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  assignRole(sessionId: string, participantId: string, request: AssignRoleRequest): Promise<MediaParticipant>;
  kick(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
  ban(sessionId: string, participantId: string, request?: ModerationReasonRequest): Promise<MediaParticipant>;
}

/** Permission Engine — participant self-service (W, P) + host reads (R, U, H). */
export interface IPermissionsModule {
  requestStage(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  cancelStageRequest(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  acceptStageInvite(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  declineStageInvite(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  requestCamera(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  requestMicrophone(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  requestScreen(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  cancelRequest(
    sessionId: string,
    participantId: string,
    request: CancelPermissionRequestRequest,
    options?: ParticipantCallOptions
  ): Promise<SelfServiceResult>;
  stopScreenShare(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  /** `POST …/accept-succession` (W, P) — accept a host-succession offer (F05). */
  acceptSuccession(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  /** `POST …/decline-succession` (W, P) — decline a host-succession offer (F05). */
  declineSuccession(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult>;
  listRequests(sessionId: string): Promise<ListPermissionRequestsResult>;
  audit(sessionId: string, params?: MediaPageParams): Promise<PermissionAuditResult>;
}

/** `/media/sessions/:sessionId/breakout-rooms…`. */
export interface IBreakoutRoomsModule {
  list(sessionId: string): Promise<ListBreakoutRoomsResult>;
  get(sessionId: string, roomId: string): Promise<BreakoutRoomWithParticipants>;
  create(sessionId: string, request: BreakoutRoomRequest): Promise<BreakoutRoomWithParticipants>;
  update(sessionId: string, roomId: string, request: BreakoutRoomRequest): Promise<BreakoutRoomWithParticipants>;
  close(sessionId: string, roomId: string): Promise<void>;
  closeAll(sessionId: string): Promise<CloseAllBreakoutRoomsResult>;
  remove(sessionId: string, roomId: string): Promise<void>;
  move(sessionId: string, roomId: string, participantId: string): Promise<BreakoutRoomParticipant>;
  returnToMain(sessionId: string, participantId: string): Promise<void>;
}

/** `/media/sessions/:sessionId/waiting-room…` (no enqueue — `join()` is the only admission gate). */
export interface IWaitingRoomModule {
  queue(sessionId: string): Promise<WaitingRoomQueue>;
  status(sessionId: string, entryId: string, options?: ParticipantCallOptions): Promise<WaitingRoomEntry>;
  admitAll(sessionId: string): Promise<AdmitAllResult>;
  admit(sessionId: string, entryId: string, request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry>;
  reject(sessionId: string, entryId: string, request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry>;
  ban(sessionId: string, entryId: string, request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry>;
}

/** `/media/sessions/:sessionId/speaker-queue…`. */
export interface ISpeakerQueueModule {
  list(sessionId: string): Promise<SpeakerQueueResult>;
  join(sessionId: string, participantId: string, request?: JoinSpeakerQueueOptions, options?: ParticipantCallOptions): Promise<SpeakerQueueEntry>;
  leave(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<void>;
  promote(sessionId: string, request?: PromoteSpeakerRequest): Promise<SpeakerQueueEntry>;
  endTurn(sessionId: string, entryId: string): Promise<void>;
  remove(sessionId: string, entryId: string): Promise<void>;
  setPriority(sessionId: string, entryId: string, priority: number): Promise<void>;
}

/** `/media/sessions/:sessionId/attendance…` (R, U, H). */
export interface IAttendanceModule {
  summary(sessionId: string): Promise<AttendanceSummaryResult>;
  events(sessionId: string, params?: MediaPageParams): Promise<AttendanceEventsResult>;
}

/** `GET /media/sessions/:sessionId/speakers`. */
export interface ISpeakersModule {
  list(sessionId: string): Promise<ActiveSpeakersResult>;
}
