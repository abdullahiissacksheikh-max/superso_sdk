import { MediaAdmission } from './enums.js';
import {
  AttendanceRecord,
  BreakoutRoomWithParticipants,
  DailyMediaUsage,
  IceServerConfig,
  MediaConstraints,
  MediaPage,
  MediaParticipant,
  MediaSession,
  ParticipantAttendanceSummary,
  PermissionAuditEntry,
  PermissionRequest,
  SpeakerQueueEntry,
  TimelineEvent,
  Track,
  VoiceRoom,
  WaitingRoomEntry,
} from './types.js';

/**
 * `data` shapes of endpoints that return a container object (contract §14
 * "Response envelopes").
 */

export type ListSessionsResult = MediaPage<MediaSession>;
export type ListVoiceRoomsResult = MediaPage<VoiceRoom>;
export type ListParticipantsResult = MediaPage<MediaParticipant>;
export type SessionTimelineResult = MediaPage<TimelineEvent>;
export type SessionTracksResult = MediaPage<Track>;
export type PermissionAuditResult = MediaPage<PermissionAuditEntry>;
export type AttendanceEventsResult = MediaPage<AttendanceRecord>;

/** `POST /sessions/:id/join` and `POST /voice-rooms/:id/join` (`dto.JoinResponse`). */
export interface MediaJoinResult {
  participant: MediaParticipant;
  /** Signed participant token (24 h). The SDK stores it automatically — see `media.participantTokens`. */
  participant_token: string;
  participant_token_expires_at: string;
  /** `waiting` → the session has a waiting room; poll `waitingRoom.status()` or listen for `waiting.admitted`. */
  admission: MediaAdmission;
  waiting_entry?: WaitingRoomEntry;
  /** Set when the participant is assigned to a breakout room — connect signaling with this id. */
  breakout_room_id?: string;
  /** `null` when the project has no STUN/TURN configured. */
  ice_servers: IceServerConfig[] | null;
  media_constraints: MediaConstraints;
  /** Always `/v1/media/signal`. */
  signal_path: string;
}

/** Self-service actions (`request-stage`, `request-camera`, …) — `{participant, request?}`. */
export interface SelfServiceResult {
  participant: MediaParticipant;
  /** The created/updated permission request (request-stage/camera/microphone/screen only). */
  request?: PermissionRequest;
}

/** `GET /sessions/by-join-token`. */
export interface JoinTokenResolution {
  session: MediaSession;
  valid: boolean;
}

/** `GET /sessions/:id/speakers`. */
export interface ActiveSpeakersResult {
  speakers: MediaParticipant[];
  count: number;
}

/** `GET /usage`. */
export interface DailyUsageResult {
  usage: DailyMediaUsage[];
  days: number;
}

/** `GET /sessions/:id/waiting-room/queue` (each entry embeds `participant`). */
export interface WaitingRoomQueue {
  entries: WaitingRoomEntry[];
  total: number;
}

/** `POST /sessions/:id/waiting-room/admit-all`. */
export interface AdmitAllResult {
  admitted: number;
}

/** `GET /sessions/:id/breakout-rooms`. */
export interface ListBreakoutRoomsResult {
  rooms: BreakoutRoomWithParticipants[];
  total: number;
}

/** `POST /sessions/:id/breakout-rooms/close-all`. */
export interface CloseAllBreakoutRoomsResult {
  closed: number;
}

/** `GET /sessions/:id/speaker-queue`. */
export interface SpeakerQueueResult {
  session_id: string;
  entries: SpeakerQueueEntry[];
  total: number;
}

/** `GET /sessions/:id/attendance`. */
export interface AttendanceSummaryResult {
  summary: ParticipantAttendanceSummary[];
  total: number;
}

/** `GET /sessions/:id/permission-requests` (pending requests). */
export interface ListPermissionRequestsResult {
  requests: PermissionRequest[];
  total: number;
}
