/**
 * Every string-literal union of the Media contract (v0.4.0). Each union is a
 * 1:1 copy of the backend's Go constants — the file named on each type is the
 * source of truth (`backend/internal/modules/media/...`). No other file in
 * this module re-declares these literal sets.
 */

/** `model.SessionType` (model/live_session.go). */
export type MediaSessionType = 'video' | 'audio' | 'screen';

/** `model.SessionStatus` — `scheduled → waiting → live → ended → archived`; `scheduled|waiting → cancelled`. */
export type MediaSessionStatus = 'scheduled' | 'waiting' | 'live' | 'ended' | 'cancelled' | 'archived';

/** `model.EndedReason` — why a session reached a terminal state. */
export type MediaSessionEndedReason =
  | 'host_ended'
  | 'room_empty'
  | 'host_leave_timeout'
  | 'admin_force_end'
  | 'system_shutdown'
  | 'cancelled'
  | 'max_duration'
  | 'expired';

/** `model.SessionVisibility`. `password_protected` requires `password` on create and on join. */
export type MediaSessionVisibility = 'public' | 'private' | 'invite_only' | 'password_protected';

/** `model.SessionMode` — drives the publish policy (contract §6). */
export type MediaSessionMode = 'conference' | 'classroom' | 'webinar' | 'voice' | 'call';

/** `model.ParticipantRole` — the role a participant last connected with. */
export type ParticipantRole = 'publisher' | 'subscriber' | 'moderator';

/**
 * `model.ParticipantStatus` — session membership.
 * `ready` = admitted, no live signaling connection; `joined` = at least one
 * live signaling connection.
 */
export type ParticipantStatus = 'waiting' | 'ready' | 'joined' | 'left' | 'kicked' | 'banned';

/** `model.ParticipantState` — stage position (Permission Engine). */
export type ParticipantState =
  | 'viewer'
  | 'waiting'
  | 'requested'
  | 'invited'
  | 'accepted'
  | 'stage'
  | 'publisher'
  | 'presenter'
  | 'muted'
  | 'removed'
  | 'kicked';

/** Server-computed quality label (empty string until telemetry has been pushed). */
export type NetworkQuality = 'excellent' | 'good' | 'fair' | 'poor';

/** `model.VoiceRoomType`. */
export type VoiceRoomType = 'open' | 'stage' | 'moderated';

/** `model.VoiceRole`. */
export type VoiceRole = 'host' | 'moderator' | 'speaker' | 'listener';

/** `model.TrackKind`. */
export type TrackKind = 'audio' | 'video';

/** `model.TrackSource`. */
export type TrackSource = 'camera' | 'microphone' | 'screen' | 'unknown';

/** Sources a client may label a published track with (`track_info` frame). */
export type TrackLabelSource = 'camera' | 'microphone' | 'screen';

/** `model.WaitingRoomStatus`. */
export type WaitingRoomStatus = 'waiting' | 'admitted' | 'rejected' | 'expired' | 'banned';

/** `model.BreakoutRoomStatus`. */
export type BreakoutRoomStatus = 'open' | 'closed';

/** `model.RequestType`. */
export type PermissionRequestType = 'camera' | 'microphone' | 'screen' | 'stage' | 'speaking';

/** Request types a participant can create and cancel (`speaking` exists only on legacy rows). */
export type CancellablePermissionRequestType = Exclude<PermissionRequestType, 'speaking'>;

/** `model.RequestStatus`. */
export type PermissionRequestStatus = 'pending' | 'approved' | 'denied' | 'cancelled' | 'expired';

/** `model.ClassroomRole` — privileged subset: owner, teacher, co_host, assistant_teacher, moderator. */
export type ClassroomRole =
  | 'viewer'
  | 'audience'
  | 'speaker'
  | 'presenter'
  | 'moderator'
  | 'co_host'
  | 'assistant_teacher'
  | 'teacher'
  | 'owner'
  | 'guest'
  | 'external_guest';

/** Roles `moderation.assignRole()` may grant (`owner` is rejected by the server with MEDIA_VALIDATION_FAILED). */
export type AssignableClassroomRole = Exclude<ClassroomRole, 'owner'>;

/** `model.SpeakerQueueStatus`. */
export type SpeakerQueueStatus = 'waiting' | 'speaking' | 'done' | 'removed';

/** `model.AttendanceEvent`. */
export type AttendanceEvent = 'joined' | 'left' | 'rejoined' | 'kicked' | 'timeout';

/** `service.ActorKind` — `actor_type` on moderation events. */
export type MediaActorType = 'admin' | 'participant' | 'api_key' | 'system';

/** Join admission outcome (`POST /sessions/:id/join`). */
export type MediaAdmission = 'admitted' | 'waiting';

/** Signaling connection lifecycle (SDK-defined, not a server enum). */
export type MediaConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

/** The two signaling roles accepted by `GET /v1/media/signal`. */
export type SignalingRole = 'publisher' | 'subscriber';
