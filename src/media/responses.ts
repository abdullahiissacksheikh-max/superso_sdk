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

// ── F08 Placement ─────────────────────────────────────────────────────────────

export interface MediaNode {
  id: string;
  external_id: string;
  region: string;
  capacity: number;
  state: 'active' | 'draining' | 'offline';
  created_at: string;
  last_seen_at: string | null;
}

export interface SessionPlacement {
  id: string;
  session_id: string;
  node_id: string;
  epoch: number;
  state: 'active' | 'ending' | 'ended';
  created_at: string;
  ended_at: string | null;
}

export interface SessionPlacementResult {
  placement: SessionPlacement;
  node: MediaNode;
  epoch: number;
}

// ── F09 Recording consent ─────────────────────────────────────────────────────

export type RecordingConsentState = 'pending' | 'granted' | 'denied' | 'withdrawn';

export interface RecordingConsent {
  id: string;
  session_id: string;
  project_id: string;
  participant_id: string | null;
  user_id: string | null;
  consent_state: RecordingConsentState;
  scope: string[];
  created_at: string;
  updated_at: string;
}

// ── F09 Processing jobs ───────────────────────────────────────────────────────

export type JobType =
  | 'record_composite'
  | 'record_individual'
  | 'transcode'
  | 'thumbnail'
  | 'caption'
  | 'package_hls';

export type JobState = 'pending' | 'claimed' | 'running' | 'done' | 'failed' | 'cancelled';

export interface ProcessingJob {
  id: string;
  session_id: string;
  project_id: string;
  job_type: JobType;
  state: JobState;
  source_ref: Record<string, unknown> | null;
  output_profile: string | null;
  worker_id: string | null;
  claimed_at: string | null;
  progress_pct: number | null;
  result_ref: Record<string, unknown> | null;
  error_message: string | null;
  retry_count: number;
  max_retries: number;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
}

// ── F11 Regional scaling ──────────────────────────────────────────────────────

export type RegionAdmissionMode = 'preferred' | 'required' | 'disabled';

export interface MediaRegion {
  id: string;
  project_id: string;
  name: string;
  display_name: string | null;
  admission_mode: RegionAdmissionMode;
  relay_enabled: boolean;
  max_relay_hops: number;
  created_at: string;
  updated_at: string;
}

// ── F10 Viewer leases ─────────────────────────────────────────────────────────

export type ViewerLeaseState = 'active' | 'expired' | 'revoked';
export type DeliveryType = 'hls' | 'dash' | 'low_latency_hls';

export interface ViewerLease {
  id: string;
  session_id: string;
  project_id: string;
  participant_id: string | null;
  delivery_type: DeliveryType;
  state: ViewerLeaseState;
  lease_token: string;
  expires_at: string;
  job_id: string | null;
  created_at: string;
  revoked_at: string | null;
}


// ── F12 E2EE key announcement ─────────────────────────────────────────────────

export type E2EEAlgorithm = 'x25519' | 'p-256';

export interface E2EEKeyResponse {
  /** Optional short-lived issuer attestation returned by listKeys. Verify before use. */
  membership?: string;
  id: string;
  session_id: string;
  participant_id: string;
  epoch: number;
  public_key: string;
  algorithm: E2EEAlgorithm;
  created_at: string;
}

// ── F12 RTMP ingest ───────────────────────────────────────────────────────────

export type RtmpState = 'idle' | 'connecting' | 'live' | 'ended' | 'error';

export interface RtmpSourceResponse {
  id: string;
  session_id: string;
  name: string;
  stream_key_prefix: string;
  state: RtmpState;
  ingest_url?: string | null;
  created_at: string;
  updated_at: string;
  /** Only present on creation or key regeneration. */
  stream_key?: string;
}

// ── F12 AI pipeline ───────────────────────────────────────────────────────────

export type AIPurpose = 'transcription' | 'moderation' | 'sentiment' | 'summary';
export type AIJobState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface AIJobResponse {
  project_id: string;
  result_ref?: Record<string, unknown> | null;
  error_message?: string | null;
  started_at?: string | null;
  metadata: unknown;
  id: string;
  session_id: string;
  purpose: AIPurpose;
  provider: string;
  state: AIJobState;
  created_at: string;
  updated_at: string;
  finished_at?: string | null;
}

// ── F12 SIP/telephony ─────────────────────────────────────────────────────────

export type SipDirection = 'inbound' | 'outbound';
export type SipLegState = 'dialing' | 'ringing' | 'connected' | 'held' | 'ended' | 'failed';

export interface SipLegResponse {
  id: string;
  session_id: string;
  direction: SipDirection;
  phone_number: string;
  display_name?: string | null;
  state: SipLegState;
  carrier_provider: string;
  carrier_ref?: string | null;
  metadata?: { connected_at?: string; terminal_at?: string; connected_ms?: number; [key: string]: unknown };
  created_at: string;
  updated_at: string;
}
