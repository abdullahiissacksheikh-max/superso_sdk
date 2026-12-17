import {
  AssignableClassroomRole,
  MediaSessionMode,
  MediaSessionStatus,
  MediaSessionType,
  MediaSessionVisibility,
  ParticipantStatus,
  CancellablePermissionRequestType,
  PermissionRequestType,
  VoiceRole,
  VoiceRoomType,
} from './enums.js';

/**
 * Request bodies and query parameters. Field names are the backend's JSON
 * names (`dto/requests.go`), so bodies go to the server untouched.
 */

// ── Pagination / filters ────────────────────────────────────────────────

/** `limit` / `offset` of every paginated list. */
export interface MediaPageParams {
  limit?: number;
  offset?: number;
}

/** `GET /sessions` query. */
export interface ListSessionsParams extends MediaPageParams {
  status?: MediaSessionStatus;
  /** `true` → voice rooms only, `false` → non-voice sessions only. */
  voice_room?: boolean;
}

/** `GET /voice-rooms` query. */
export interface ListVoiceRoomsParams extends MediaPageParams {
  status?: MediaSessionStatus;
}

/** Participant list filters (`GET /participants`, `/sessions/:id/participants`, `/voice-rooms/:id/participants`). */
export interface ListParticipantsParams extends MediaPageParams {
  status?: ParticipantStatus;
  publishers_only?: boolean;
  is_publisher?: boolean;
  voice_role?: VoiceRole;
}

// ── Sessions ────────────────────────────────────────────────────────────

/** `dto.CreateSessionRequest`. Omitted booleans fall back to project settings / documented defaults. */
export interface CreateSessionRequest {
  title: string;
  description?: string;
  type?: MediaSessionType;
  visibility?: MediaSessionVisibility;
  /** Required when `visibility = "password_protected"`. */
  password?: string;
  session_mode?: MediaSessionMode;
  max_publishers?: number;
  max_participants?: number;
  waiting_room?: boolean;
  screen_share_enabled?: boolean;
  guest_allowed?: boolean;
  attendance_enabled?: boolean;
  allow_self_unmute?: boolean;
  /** Default 600; 0 disables the host-leave timeout. */
  host_leave_timeout_sec?: number;
  topic?: string;
  scheduled_at?: string;
  expires_at?: string;
  metadata?: Record<string, unknown>;
  /**
   * When `true`, the server sends a host-succession offer to the next-eligible
   * participant when the host leaves, instead of relying solely on the
   * host-leave timeout (F05).
   */
  opt_in_succession?: boolean;
  /**
   * Owning end user when a trusted server creates the session on a user's
   * behalf (no end-user JWT on the request). Ignored when the request
   * carries an end-user access token — that user is the owner.
   */
  host_user_id?: string;
  /**
   * F06 — only effective when `session_mode` is `"call"`. List of end-user IDs
   * to invite (ring). Invites are created immediately after session creation.
   */
  invite_subjects?: string[];
  /**
   * F06 — ring deadline in seconds (default 60). 0 = use server default.
   */
  call_ring_deadline_sec?: number;
}

/** `dto.UpdateSessionRequest` — partial update. */
export interface UpdateSessionRequest {
  title?: string;
  description?: string;
  topic?: string;
  room_locked?: boolean;
  waiting_room?: boolean;
  guest_allowed?: boolean;
  screen_share_enabled?: boolean;
  allow_self_unmute?: boolean;
  max_publishers?: number;
  max_participants?: number;
  host_leave_timeout_sec?: number;
}

/** `dto.JoinRequest` — `POST /sessions/:id/join` and `POST /voice-rooms/:id/join`. */
export interface JoinSessionRequest {
  /** Guests only. */
  display_name?: string;
  /** `password_protected` sessions. */
  password?: string;
  /** `private` / `invite_only` sessions. */
  join_token?: string;
  /**
   * Resume an existing participant row. When omitted the SDK sends the
   * token it stored for this session (if still valid) unless
   * `JoinOptions.resume === false`.
   */
  participant_token?: string;
  platform?: string;
  sdk_version?: string;
  app_version?: string;
  network_type?: string;
}

/** SDK-side options of `sessions.join()` / `voiceRooms.join()`. */
export interface JoinOptions {
  /** Send the stored participant token for this session to resume the same participant (default `true`). */
  resume?: boolean;
}

// ── Voice rooms ─────────────────────────────────────────────────────────

/** `dto.CreateVoiceRoomRequest`. */
export interface CreateVoiceRoomRequest {
  title: string;
  description?: string;
  visibility?: MediaSessionVisibility;
  password?: string;
  room_type?: VoiceRoomType;
  allow_listeners_to_speak?: boolean;
  require_hand_raise?: boolean;
  max_participants?: number;
  waiting_room?: boolean;
  guest_allowed?: boolean;
  topic?: string;
  scheduled_at?: string;
  expires_at?: string;
  host_user_id?: string;
}

/** `dto.UpdateVoiceRoomRequest` — partial update. */
export interface UpdateVoiceRoomRequest {
  title?: string;
  description?: string;
  topic?: string;
  room_type?: VoiceRoomType;
  allow_listeners_to_speak?: boolean;
  require_hand_raise?: boolean;
  room_locked?: boolean;
}

// ── Participant self-service ────────────────────────────────────────────

/** `dto.MediaStateRequest` — the participant's client-side media state. */
export interface MediaStateRequest {
  camera_enabled?: boolean;
  microphone_enabled?: boolean;
  screen_share_active?: boolean;
}

/** Optional reason body of the self-service request actions (max 500 characters). */
export interface SelfServiceRequest {
  reason?: string;
}

/** `cancel-request` body. */
export interface CancelPermissionRequestRequest {
  request_type: CancellablePermissionRequestType;
}

/** `dto.TelemetryRequest` — client WebRTC stats (partial updates allowed). */
export interface TelemetryPayload {
  bitrate_kbps?: number;
  packet_loss_pct?: number;
  rtt_ms?: number;
  jitter_ms?: number;
  network_type?: string;
  ice_state?: string;
  dtls_state?: string;
}

/** @deprecated alias kept for source compatibility — use `TelemetryPayload`. */
export type PushTelemetryRequest = TelemetryPayload;

// ── Host moderation ─────────────────────────────────────────────────────

/** Optional reason of every host moderation action (included in the realtime event and the audit log). */
export interface ModerationReasonRequest {
  reason?: string;
}

/** `assign-role` body. The server refuses `owner` and any role of rank ≥ the actor's own. */
export interface AssignRoleRequest {
  role: AssignableClassroomRole;
  reason?: string;
}

/** Waiting-room decision body (`admit` / `reject` / `ban`). */
export interface WaitingRoomDecisionRequest {
  reason?: string;
}

// ── Breakout rooms ──────────────────────────────────────────────────────

/** `dto.BreakoutRoomRequest` — create or rename. */
export interface BreakoutRoomRequest {
  title: string;
}

/** @deprecated alias — use `BreakoutRoomRequest`. */
export type CreateBreakoutRoomRequest = BreakoutRoomRequest;
/** @deprecated alias — use `BreakoutRoomRequest`. */
export type UpdateBreakoutRoomRequest = BreakoutRoomRequest;

// ── Speaker queue ───────────────────────────────────────────────────────

/** `speakerQueue.join()` options (the SDK sends `{participant_id, reason}`). */
export interface JoinSpeakerQueueOptions {
  reason?: string;
}

/** `dto.PromoteSpeakerRequest` — omit `entry_id` to promote the next waiting entry. */
export interface PromoteSpeakerRequest {
  entry_id?: string;
}

// ── Settings ────────────────────────────────────────────────────────────

/** `dto.UpdateSettingsRequest` — partial update of project media settings. */
export interface UpdateMediaSettingsRequest {
  enabled?: boolean;
  max_sessions?: number;
  max_publishers_per_session?: number;
  max_participants_per_session?: number;
  max_session_duration_sec?: number;
  connection_timeout_sec?: number;
  voice_rooms_enabled?: boolean;
  webrtc_enabled?: boolean;
  stun_urls?: string[];
  turn_enabled?: boolean;
  turn_url?: string;
  turn_username?: string;
  turn_credential?: string;
  max_video_bitrate_kbps?: number;
  max_audio_bitrate_kbps?: number;
  default_resolution?: string;
  default_fps?: number;
  noise_suppression?: boolean;
  echo_cancellation?: boolean;
  waiting_room_default?: boolean;
  screen_share_default?: boolean;
  moderation_enabled?: boolean;
  analytics_enabled?: boolean;
  audit_enabled?: boolean;
}

// ── F09 Recording consent ────────────────────────────────────────────────────

export interface SetConsentRequest {
  consent_state: 'pending' | 'granted' | 'denied' | 'withdrawn';
  scope?: string[];
  participant_id?: string;
  user_id?: string;
}

export interface CreateJobRequest {
  /** Individual exports need a trusted source_ref containing capture_id and participant_id. */
  job_type: 'record_composite' | 'record_individual' | 'transcode' | 'package_hls';
  source_ref?: Record<string, unknown>;
  max_retries?: number;
}

// ── F10 Viewer leases ─────────────────────────────────────────────────────────

export interface IssueViewerLeaseRequest {
  delivery_type?: 'hls';
  participant_id?: string;
  job_id?: string;
}

// ── Per-call options ────────────────────────────────────────────────────

/**
 * Options of every participant self-service call. By default the SDK sends
 * the participant token it stored from `join()` (or a signaling `ready`
 * frame) for that session + participant as `X-Media-Participant-Token`.
 * Pass `participantToken` to use a specific token instead (e.g. a token
 * persisted by your app across page reloads). The end-user access token
 * (`Authorization: Bearer`) is always sent when set and is an equally valid
 * proof for signed-in users.
 */
export interface ParticipantCallOptions {
  participantToken?: string;
}
