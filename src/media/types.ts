import {
  AttendanceEvent,
  BreakoutRoomStatus,
  ClassroomRole,
  MediaConnectionState,
  MediaSessionEndedReason,
  MediaSessionMode,
  MediaSessionStatus,
  MediaSessionType,
  MediaSessionVisibility,
  NetworkQuality,
  ParticipantRole,
  ParticipantState,
  ParticipantStatus,
  PermissionRequestStatus,
  PermissionRequestType,
  SignalingRole,
  SpeakerQueueStatus,
  TrackKind,
  TrackSource,
  VoiceRole,
  VoiceRoomType,
  WaitingRoomStatus,
} from './enums.js';

/**
 * Domain objects of the Media contract (v0.4.0). Every interface mirrors the
 * JSON produced by the backend field-for-field — the Go type named on each
 * interface is the source of truth. Go `omitempty` / pointer fields are
 * optional (`?`) here; everything else is always present.
 *
 * Timestamps are RFC 3339 strings. UUIDs are strings.
 */

/** Paginated list envelope (`data` of every paginated list endpoint). Query: `limit`, `offset`. */
export interface MediaPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

/** `dto.SessionResponse` — a session (voice rooms are sessions with `voice_room = true`). */
export interface MediaSession {
  id: string;
  project_id: string;
  title: string;
  description?: string;
  topic?: string;
  type: MediaSessionType;
  status: MediaSessionStatus;
  visibility: MediaSessionVisibility;
  session_mode: MediaSessionMode;
  voice_room: boolean;
  /** Only present on voice rooms. */
  room_type?: VoiceRoomType;
  allow_listeners_to_speak: boolean;
  require_hand_raise: boolean;
  host_participant_id?: string;
  max_publishers: number;
  max_participants: number;
  waiting_room: boolean;
  room_locked: boolean;
  screen_share_enabled: boolean;
  guest_allowed: boolean;
  attendance_enabled: boolean;
  allow_self_unmute: boolean;
  /** Invite secret — only returned to the dashboard, the session owner and privileged participants. */
  join_token?: string;
  metadata?: Record<string, unknown>;
  peak_publishers: number;
  peak_participants: number;
  total_participants: number;
  duration_sec: number;
  scheduled_at?: string;
  started_at?: string;
  ended_at?: string;
  expires_at?: string;
  ended_reason?: MediaSessionEndedReason;
  archived_at?: string;
  host_left_at?: string;
  host_leave_timeout_sec: number;
  last_activity_at?: string;
  /** Capability profile frozen at session creation (F04). Present after session start. */
  capability_snapshot?: CapabilitiesResponse;
  /** When true, host-succession offer is sent to the next-eligible participant when the host leaves (F05). */
  opt_in_succession: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

/** A voice room (`voice_room = true`, `room_type` always present). */
export interface VoiceRoom extends MediaSession {
  room_type: VoiceRoomType;
}

/**
 * `dto.ParticipantResponse` — the public participant view. `email`,
 * `ip_address` and `user_agent` are only ever populated on the Admin API and
 * are therefore absent from every SDK response and realtime event.
 */
export interface MediaParticipant {
  id: string;
  session_id: string;
  user_id?: string;
  status: ParticipantStatus;
  role: ParticipantRole;
  is_publisher: boolean;
  connection_state: string;
  network_quality: NetworkQuality | '';

  display_name?: string;
  username?: string;
  avatar_url?: string;
  guest_id?: string;
  is_guest: boolean;
  /** Admin API only. */
  email?: string;
  /** Admin API only. */
  ip_address?: string;
  /** Admin API only. */
  user_agent?: string;
  country?: string;

  browser?: string;
  browser_version?: string;
  os?: string;
  device_type?: string;
  platform?: string;
  network_type?: string;
  sdk_version?: string;
  app_version?: string;

  camera_enabled: boolean;
  microphone_enabled: boolean;
  screen_share_active: boolean;
  had_camera: boolean;
  had_microphone: boolean;
  had_screen: boolean;

  is_speaking: boolean;
  audio_level?: number;
  last_spoke_at?: string;
  total_spoke_sec: number;

  participant_state: ParticipantState;
  classroom_role: ClassroomRole;
  voice_role?: VoiceRole;
  is_host: boolean;
  camera_permission: boolean;
  microphone_permission: boolean;
  screen_permission: boolean;
  publish_permission: boolean;
  can_unmute: boolean;
  is_muted: boolean;
  force_muted: boolean;
  video_hidden: boolean;
  is_pinned: boolean;
  is_spotlighted: boolean;
  hand_raised_at?: string;
  request_type?: PermissionRequestType;
  request_reason?: string;
  stage_requested_at?: string;
  invited_at?: string;

  bitrate_kbps?: number;
  packet_loss_pct?: number;
  rtt_ms?: number;
  jitter_ms?: number;
  connection_score?: number;
  ice_state?: string;
  dtls_state?: string;

  disconnect_reason?: string;
  reconnect_count: number;
  joined_at: string;
  left_at?: string;
  last_seen_at?: string;
  duration_sec: number;
  /** True while this participant holds an unanswered host-succession offer (F05). */
  succession_offered?: boolean;
}

/** Server-computed connection quality of a participant (`telemetry.connectionQuality()`). */
export interface ConnectionQuality {
  connection_score: number | null;
  network_quality: NetworkQuality | null;
}

/** `GET /participants/:participantId` — `{participant, tracks}`. */
export interface MediaParticipantDetail {
  participant: MediaParticipant;
  tracks: Track[];
}

/** `engine.ICEServerConfig` — pass straight to `new RTCPeerConnection({ iceServers })`. */
export interface IceServerConfig {
  urls: string[];
  username?: string;
  credential?: string;
}

/**
 * `engine.MediaConstraints` — capture/encoding HINTS from the project's media
 * settings. The SDK does not capture media; apply these to `getUserMedia` /
 * `RTCRtpSender.setParameters`. The SFU forwards a single layer and does not
 * transcode — `simulcast` is always `false`; never enable multiple encodings.
 */
export interface MediaConstraints {
  max_video_bitrate_kbps: number;
  max_audio_bitrate_kbps: number;
  /** e.g. `"720p"`. */
  resolution: string;
  fps: number;
  noise_suppression: boolean;
  echo_cancellation: boolean;
  simulcast: false;
}

/** `dto.WaitingEntry` — a waiting-room entry (`participant` embedded in queue listings). */
export interface WaitingRoomEntry {
  id: string;
  session_id: string;
  participant_id: string;
  status: WaitingRoomStatus;
  position: number;
  reviewed_at?: string;
  ban_reason?: string;
  ban_expires_at?: string;
  created_at: string;
  updated_at: string;
  participant?: MediaParticipant;
}

/** `model.LiveSessionEvent` — one timeline row. */
export interface TimelineEvent {
  id: string;
  session_id: string;
  project_id: string;
  participant_id?: string;
  event_type: string;
  data?: unknown;
  created_at: string;
}

/** `model.LiveTrack` — one persisted media track. */
export interface Track {
  id: string;
  session_id: string;
  project_id: string;
  participant_id: string;
  track_id: string;
  kind: TrackKind;
  source: TrackSource;
  codec?: string;
  ssrc?: number;
  rid?: string;
  mid?: string;
  muted: boolean;
  enabled: boolean;
  bitrate_kbps?: number;
  width?: number;
  height?: number;
  fps?: number;
  keyframe_count: number;
  packets_sent: number;
  bytes_sent: number;
  started_at: string;
  ended_at?: string;
  duration_sec: number;
  created_at: string;
}

/** `model.LiveUsage` — one day of `GET /usage`. */
export interface DailyMediaUsage {
  id: string;
  project_id: string;
  date: string;
  total_sessions: number;
  total_duration_sec: number;
  total_publishers: number;
  total_participants: number;
  peak_concurrent_publishers: number;
  peak_concurrent_participants: number;
  total_bandwidth_bytes: number;
  total_errors: number;
  /** Policy-dropped packets accumulated from track-end events (F03/F07). */
  total_dropped_packets: number;
  updated_at: string;
}

/** `model.PermissionStats` — embedded in the overview. */
export interface PermissionStats {
  pending_requests: number;
  waiting_users: number;
  audience: number;
  on_stage: number;
  publishing: number;
  screen_sharing: number;
  muted: number;
  camera_disabled: number;
  pinned: number;
  spotlighted: number;
}

/** `dto.Overview` — `GET /overview`. */
export interface MediaOverview {
  active_sessions: number;
  active_publishers: number;
  active_subscribers: number;
  live_sessions: number;
  today_sessions: number;
  today_publishers: number;
  today_participants: number;
  today_duration_sec: number;
  today_bandwidth_bytes: number;
  peak_concurrent_participants: number;
  peak_concurrent_publishers: number;
  media_enabled: boolean;
  permission_stats?: PermissionStats;
  updated_at: string;
}

/** `model.MediaSettings` — `GET`/`PUT /settings`. */
export interface MediaSettings {
  id: string;
  project_id: string;
  enabled: boolean;
  max_sessions: number;
  max_publishers_per_session: number;
  max_participants_per_session: number;
  max_session_duration_sec: number;
  connection_timeout_sec: number;
  voice_rooms_enabled: boolean;
  webrtc_enabled: boolean;
  stun_urls: string[];
  turn_enabled: boolean;
  turn_url?: string;
  turn_username?: string;
  turn_credential?: string;
  max_video_bitrate_kbps: number;
  max_audio_bitrate_kbps: number;
  default_resolution: string;
  default_fps: number;
  noise_suppression: boolean;
  echo_cancellation: boolean;
  waiting_room_default: boolean;
  screen_share_default: boolean;
  moderation_enabled: boolean;
  analytics_enabled: boolean;
  audit_enabled: boolean;
  created_at: string;
  updated_at: string;
}

/** `model.BreakoutRoom`. */
export interface BreakoutRoom {
  id: string;
  session_id: string;
  project_id: string;
  title: string;
  status: BreakoutRoomStatus;
  created_by?: string;
  participant_count: number;
  created_at: string;
  ended_at?: string;
  updated_at: string;
}

/** `dto.BreakoutRoom` — a breakout room with its current members (list/get/create/update responses). */
export interface BreakoutRoomWithParticipants extends BreakoutRoom {
  participant_ids: string[];
}

/** `model.BreakoutRoomParticipant` — `breakoutRooms.move()` result. */
export interface BreakoutRoomParticipant {
  id: string;
  breakout_room_id: string;
  session_id: string;
  participant_id: string;
  project_id: string;
  moved_by?: string;
  joined_at: string;
  left_at?: string;
}

/** `model.ParticipantAttendanceSummary`. */
export interface ParticipantAttendanceSummary {
  participant_id: string;
  user_id?: string;
  join_count: number;
  total_duration_sec: number;
  first_joined_at?: string;
  last_left_at?: string;
  present: boolean;
}

/** `model.AttendanceRecord` — `GET /attendance/events` item. */
export interface AttendanceRecord {
  id: string;
  session_id: string;
  participant_id: string;
  project_id: string;
  user_id?: string;
  event: AttendanceEvent;
  duration_sec?: number;
  created_at: string;
}

/** `model.SpeakerQueueEntry`. */
export interface SpeakerQueueEntry {
  id: string;
  session_id: string;
  participant_id: string;
  project_id: string;
  position: number;
  status: SpeakerQueueStatus;
  reason?: string;
  priority: number;
  started_at?: string;
  ended_at?: string;
  duration_sec?: number;
  created_at: string;
  updated_at: string;
}

/** `model.PermissionRequest`. */
export interface PermissionRequest {
  id: string;
  session_id: string;
  participant_id: string;
  project_id: string;
  request_type: PermissionRequestType;
  status: PermissionRequestStatus;
  reason?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

/** `model.PermissionAudit` — immutable permission audit row. */
export interface PermissionAuditEntry {
  id: string;
  session_id: string;
  participant_id: string;
  project_id: string;
  /** Participant id of the moderator; absent for self-service and admin actions. */
  changed_by?: string;
  /** The action name, e.g. `approve-camera`, `request-stage`. */
  action: string;
  previous_state?: PermissionSnapshot;
  new_state?: PermissionSnapshot;
  reason?: string;
  created_at: string;
}

/** `model.PermissionSnapshot`. */
export interface PermissionSnapshot {
  participant_state: string;
  camera_permission: boolean;
  microphone_permission: boolean;
  screen_permission: boolean;
  publish_permission: boolean;
  can_unmute: boolean;
  is_muted: boolean;
  is_pinned: boolean;
  is_spotlighted: boolean;
}

// ── Capabilities (F04) ───────────────────────────────────────────────────

/** Feature flags returned by `GET /media/capabilities`. */
export interface CapabilityFeatures {
  webrtc: boolean;
  voice_rooms: boolean;
  screen_share: boolean;
  waiting_room: boolean;
  moderation: boolean;
  analytics: boolean;
  audit: boolean;
  recording: boolean;
  broadcast: boolean;
  e2ee: boolean;
}

/** Hard limits returned by `GET /media/capabilities`. */
export interface CapabilityLimits {
  max_sessions: number;
  max_publishers_per_session: number;
  max_participants_per_session: number;
  max_session_duration_sec: number;
  max_video_bitrate_kbps: number;
  max_audio_bitrate_kbps: number;
}

/**
 * `dto.CapabilitiesResponse` — project capability profile (`GET /media/capabilities`).
 * This is an immutable snapshot of what the project can do at the time it
 * is called; sessions also carry a frozen snapshot recorded at creation.
 */
export interface CapabilitiesResponse {
  profile: string;
  version: number;
  codecs: string[];
  features: CapabilityFeatures;
  limits: CapabilityLimits;
  turn_secret_configured: boolean;
}

// ── Signaling ────────────────────────────────────────────────────────────

/** An ICE candidate as exchanged over the signaling channel. */
export interface IceCandidatePayload {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

/** A session description (offer/answer) as exchanged over the signaling channel. */
export interface SessionDescriptionPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

/** SDK-level snapshot of a signaling connection. */
export interface MediaConnectionInfo {
  state: MediaConnectionState;
  sessionId?: string;
  role?: SignalingRole;
  participantId?: string;
  breakoutRoomId?: string;
  reconnectAttempts: number;
  /** The last server `disconnect` code received on this connection, if any. */
  lastDisconnectCode?: string;
}
