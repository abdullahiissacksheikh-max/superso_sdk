import { HttpClient } from '../client/index.js';
import { AttendanceEvent, ClassroomRole, MediaActorType, MediaSessionEndedReason, MediaSessionStatus, PermissionRequestType, VoiceRole } from './enums.js';
import { BreakoutRoom, BreakoutRoomWithParticipants, MediaParticipant, MediaSession, SpeakerQueueEntry, WaitingRoomEntry } from './types.js';

/** Call the returned function to stop receiving events for that registration. */
export type MediaUnsubscribe = () => void;

/**
 * A minimal, dependency-free pub/sub primitive shared by this file (channel
 * event dispatch) and connection.ts (signaling lifecycle events).
 */
export class SimpleEmitter<EventMap extends object> {
  private readonly listeners = new Map<keyof EventMap, Set<(payload: never) => void>>();

  on<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): MediaUnsubscribe {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as (payload: never) => void);
    return () => {
      set!.delete(handler as (payload: never) => void);
    };
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of Array.from(set)) {
      (handler as (payload: EventMap[K]) => void)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

/**
 * Canonical realtime event names published on channel `media.<sessionId>`.
 * Mirrors `AllEvents` in `backend/internal/modules/media/service/events.go`,
 * in the same order.
 */
export const MEDIA_CANONICAL_EVENTS = [
  'session_started',
  'session_updated',
  'session_ended',
  'session_archived',
  'room_empty',
  'host_left',
  'host_returned',
  'participant_joined',
  'participant_left',
  'participant_reconnected',
  'participant_kicked',
  'participant_banned',
  'participant_media_state_changed',
  'participant_speaking_changed',
  'participant_state_changed',
  'participant_role_changed',
  'participant_requested_stage',
  'participant_cancelled_request',
  'participant_stage_approved',
  'participant_stage_rejected',
  'participant_invited_to_stage',
  'participant_invite_accepted',
  'participant_invite_declined',
  'participant_removed_stage',
  'participant_promoted',
  'participant_demoted',
  'camera_requested',
  'microphone_requested',
  'screen_requested',
  'camera_permission_granted',
  'camera_permission_revoked',
  'camera_permission_rejected',
  'microphone_permission_granted',
  'microphone_permission_revoked',
  'microphone_permission_rejected',
  'screen_permission_granted',
  'screen_permission_revoked',
  'screen_permission_rejected',
  'screen_share_started',
  'screen_share_stopped',
  'participant_muted',
  'participant_unmuted',
  'participant_force_muted',
  'participant_force_mute_cleared',
  'participant_video_hidden',
  'participant_video_visible',
  'participant_pinned',
  'participant_unpinned',
  'participant_spotlighted',
  'participant_unspotlighted',
  'voice_room.started',
  'voice_room.updated',
  'voice.participant_joined',
  'voice.hand_raised',
  'voice.hand_lowered',
  'voice.speaker_promoted',
  'voice.speaker_removed',
  'voice.muted',
  'voice.unmuted',
  'voice.host_changed',
  'voice.moderator_added',
  'voice.moderator_removed',
  'breakout.created',
  'breakout.updated',
  'breakout.closed',
  'breakout.deleted',
  'breakout.participant_joined',
  'breakout.participant_left',
  'waiting.participant_joined',
  'waiting.admitted',
  'waiting.rejected',
  'waiting.banned',
  'attendance.joined',
  'attendance.left',
  'speaker_queue.updated',
  'speaker_queue.promoted',
  'speaker_queue.done',
  // F05 opt-in succession
  'succession.offered',
  'succession.accepted',
  'succession.declined',
  // F06 calling lifecycle
  'call.invited',
  'call.accepted',
  'call.declined',
  'call.missed',
  'call.cancelled',
  // F09 recording consent and processing jobs
  'recording.consent_requested',
  'recording.consent_updated',
  'recording.started',
  'recording.stopped',
  'job.created',
  'job.state_changed',
  'job.done',
  'job.failed',
  // F10 viewer lease
  'viewer.lease_expiring',
  // F12 E2EE key announcement
  'e2ee.key_announced',
  'e2ee.epoch_changed',
  // F12 RTMP ingest
  'rtmp.source_live',
  'rtmp.source_ended',
  // F12 AI pipeline
  'ai.job_requested',
  'ai.job_cancelled',
  'ai.job_completed',
  'ai.job_failed',
  // F12 SIP telephony
  'sip.leg_dialing',
  'sip.leg_connected',
  'sip.leg_ended',
] as const;

/**
 * Every event the backend publishes on `media.<sessionId>` — exactly
 * `service.AllEvents`. Anything else arriving on the channel is still
 * delivered to raw `subscribe()` handlers, untyped.
 */
export const MEDIA_EVENT_NAMES = MEDIA_CANONICAL_EVENTS;

// ── Payloads ─────────────────────────────────────────────────────────────

/** Every Media event carries `session_id`. */
export interface MediaEventBase {
  /** Stable worker transition ID for duplicate delivery across reconnects. */
  event_id?: string;
  session_id: string;
}

/**
 * Participant events: `participant_id` + the public participant view
 * (never ip/user-agent/email). Moderation-driven events add the actor
 * (`actor_id` = acting participant id, `null` for admin / API-key actors) and
 * the free-text `reason` when one was supplied.
 */
export interface ParticipantEventPayload extends MediaEventBase {
  participant_id: string;
  participant: MediaParticipant;
  actor_id?: string | null;
  actor_type?: MediaActorType;
  reason?: string;
}

/** Self-service permission events (request-*, cancel-request). */
export interface PermissionRequestEventPayload extends ParticipantEventPayload {
  request_id?: string;
  request_type?: PermissionRequestType;
}

/** Voice events carry the participant's current voice role. */
export interface VoiceParticipantEventPayload extends ParticipantEventPayload {
  voice_role?: VoiceRole;
}

/** Waiting-room decision events. */
export interface WaitingDecisionEventPayload extends ParticipantEventPayload {
  entry_id: string;
  entry: WaitingRoomEntry;
}

export interface MediaEventPayloadMap {
  // Session
  session_started: MediaEventBase & { status: MediaSessionStatus; started_at?: string };
  session_updated: MediaEventBase & { session: MediaSession };
  session_ended: MediaEventBase & { status: MediaSessionStatus; ended_reason: MediaSessionEndedReason; ended_at?: string };
  session_archived: MediaEventBase & { archived_at?: string };
  room_empty: MediaEventBase;
  host_left: MediaEventBase & { host_left_at: string; timeout_sec: number };
  host_returned: MediaEventBase & { returned_at: string };

  // Participants
  participant_joined: ParticipantEventPayload & { rejoin: boolean };
  participant_left: ParticipantEventPayload & { duration_sec: number; reason: string };
  participant_reconnected: ParticipantEventPayload & { reconnect_count: number };
  participant_kicked: ParticipantEventPayload;
  participant_banned: ParticipantEventPayload;
  participant_media_state_changed: ParticipantEventPayload;
  participant_speaking_changed: MediaEventBase & {
    participant_id: string;
    is_speaking: boolean;
    audio_level: number;
    last_spoke_at?: string | null;
  };
  participant_state_changed: PermissionRequestEventPayload;
  participant_role_changed: ParticipantEventPayload & { role: ClassroomRole };

  // Permissions / stage
  participant_requested_stage: PermissionRequestEventPayload;
  participant_cancelled_request: PermissionRequestEventPayload;
  participant_stage_approved: ParticipantEventPayload;
  participant_stage_rejected: ParticipantEventPayload;
  participant_invited_to_stage: ParticipantEventPayload;
  participant_invite_accepted: ParticipantEventPayload;
  participant_invite_declined: ParticipantEventPayload;
  participant_removed_stage: ParticipantEventPayload;
  participant_promoted: ParticipantEventPayload;
  participant_demoted: ParticipantEventPayload;
  camera_requested: PermissionRequestEventPayload;
  microphone_requested: PermissionRequestEventPayload;
  screen_requested: PermissionRequestEventPayload;
  /** Moderator decisions on camera / microphone / screen permissions (grant, revoke, reject a request). */
  camera_permission_granted: ParticipantEventPayload;
  camera_permission_revoked: ParticipantEventPayload;
  camera_permission_rejected: ParticipantEventPayload;
  microphone_permission_granted: ParticipantEventPayload;
  microphone_permission_revoked: ParticipantEventPayload;
  microphone_permission_rejected: ParticipantEventPayload;
  screen_permission_granted: ParticipantEventPayload;
  screen_permission_revoked: ParticipantEventPayload;
  screen_permission_rejected: ParticipantEventPayload;
  screen_share_started: ParticipantEventPayload;
  screen_share_stopped: ParticipantEventPayload;
  participant_muted: ParticipantEventPayload;
  /** `self: true` when the participant unmuted itself via media-state. */
  participant_unmuted: ParticipantEventPayload & { self?: boolean };
  participant_force_muted: ParticipantEventPayload;
  participant_force_mute_cleared: ParticipantEventPayload;
  participant_video_hidden: ParticipantEventPayload;
  participant_video_visible: ParticipantEventPayload;
  participant_pinned: ParticipantEventPayload;
  participant_unpinned: ParticipantEventPayload;
  participant_spotlighted: ParticipantEventPayload;
  participant_unspotlighted: ParticipantEventPayload;

  // Voice rooms
  'voice_room.started': MediaEventBase & { status: MediaSessionStatus; started_at?: string };
  'voice_room.updated': MediaEventBase & { session: MediaSession };
  'voice.participant_joined': VoiceParticipantEventPayload;
  'voice.hand_raised': VoiceParticipantEventPayload;
  'voice.hand_lowered': VoiceParticipantEventPayload;
  'voice.speaker_promoted': VoiceParticipantEventPayload;
  'voice.speaker_removed': VoiceParticipantEventPayload;
  'voice.muted': VoiceParticipantEventPayload;
  'voice.unmuted': VoiceParticipantEventPayload;
  'voice.host_changed': ParticipantEventPayload & { new_host_participant_id: string };
  'voice.moderator_added': VoiceParticipantEventPayload;
  'voice.moderator_removed': VoiceParticipantEventPayload;

  // Breakout rooms
  'breakout.created': MediaEventBase & { room: BreakoutRoomWithParticipants };
  'breakout.updated': MediaEventBase & { room: BreakoutRoom };
  'breakout.closed': MediaEventBase & { room_id: string };
  'breakout.deleted': MediaEventBase & { room_id: string };
  'breakout.participant_joined': MediaEventBase & { room_id: string; participant_id: string };
  /** `room_id` is absent and `returned: true` when a host returned the participant to the main room. */
  'breakout.participant_left': MediaEventBase & { room_id?: string; participant_id: string; returned?: boolean };

  // Waiting room
  'waiting.participant_joined': ParticipantEventPayload & { entry: WaitingRoomEntry };
  'waiting.admitted': WaitingDecisionEventPayload;
  'waiting.rejected': WaitingDecisionEventPayload;
  'waiting.banned': WaitingDecisionEventPayload;

  // Attendance & speaker queue
  'attendance.joined': MediaEventBase & { participant_id: string; event: AttendanceEvent };
  'attendance.left': MediaEventBase & { participant_id: string; event: AttendanceEvent; duration_sec: number };
  'speaker_queue.updated': MediaEventBase & { queue: SpeakerQueueEntry[] };
  'speaker_queue.promoted': MediaEventBase & { entry_id: string; participant_id: string };
  'speaker_queue.done': MediaEventBase & { entry_id: string; participant_id: string };

  // F05 opt-in succession
  /** Sent to the participant who is being offered the host role. */
  'succession.offered': MediaEventBase & { offered_participant_id: string };
  /** Sent to all participants when a succession offer is accepted. */
  'succession.accepted': ParticipantEventPayload & { new_host_participant_id: string };
  /** Sent to all participants when a succession offer is declined. */
  'succession.declined': ParticipantEventPayload;

  // F09 recording consent and processing jobs
  /** Sent when a participant's recording consent is requested. */
  'recording.consent_requested': MediaEventBase & { participant_id: string };
  /** Sent when a participant's consent state changes. */
  'recording.consent_updated': MediaEventBase & {
    participant_id: string | null;
    consent_state: 'pending' | 'granted' | 'denied' | 'withdrawn';
    scope: string[];
  };
  /** Sent when the server starts capturing the session. Show participants that they are recorded. */
  'recording.started': MediaEventBase & { breakout_room_id?: string };
  /** Sent when the server stops capturing the session. */
  'recording.stopped': MediaEventBase & { breakout_room_id?: string };
  /** Sent when a processing job is created. */
  'job.created': MediaEventBase & { job_id: string; job_type: string };
  /** Sent whenever a job transitions state. */
  'job.state_changed': MediaEventBase & {
    job_id: string;
    job_type: string;
    state: 'pending' | 'claimed' | 'running' | 'done' | 'failed' | 'cancelled';
    progress_pct: number | null;
  };
  /** Sent when a processing job completes successfully. */
  'job.done': MediaEventBase & { job_id: string; job_type: string; result_ref: Record<string, unknown> | null };
  /** Sent when a processing job fails. */
  'job.failed': MediaEventBase & {
    job_id: string;
    job_type: string;
    error_message: string | null;
    retry_count: number;
  };
  // F10 viewer leases
  /** Sent ~10 s before a viewer lease expires. */
  'viewer.lease_expiring': MediaEventBase & { lease_token: string; expires_at: string };
  // F12 E2EE key announcement
  /** Sent when a participant announces a public key (epoch=0 initial key). */
  'e2ee.key_announced': MediaEventBase & { participant_id: string; epoch: number; algorithm: string };
  /** Sent when a participant rekeys (epoch > 0). */
  'e2ee.epoch_changed': MediaEventBase & { participant_id: string; epoch: number; algorithm: string };
  // F12 RTMP ingest
  /** Sent when an RTMP source starts streaming. */
  'rtmp.source_live': MediaEventBase & { rtmp_source_id: string; name: string; state?: import('./responses.js').RtmpState };
  /** Sent when an RTMP source stops streaming. */
  'rtmp.source_ended': MediaEventBase & { rtmp_source_id: string; name: string; state?: import('./responses.js').RtmpState };
  // F12 AI pipeline
  /** Sent when an AI pipeline job is created. */
  'ai.job_requested': MediaEventBase & { ai_job_id: string; purpose: string };
  /** Sent when an AI pipeline job is cancelled. */
  'ai.job_cancelled': MediaEventBase & { ai_job_id: string };
  /** Sent when an AI pipeline job completes. */
  'ai.job_completed': MediaEventBase & { ai_job_id: string; purpose: string };
  /** Sent when an AI pipeline job fails. */
  'ai.job_failed': MediaEventBase & { ai_job_id: string; error_message?: string };
  // F12 SIP telephony
  /** Sent when a SIP leg starts dialing. */
  'sip.leg_dialing': MediaEventBase & { sip_leg_id: string; direction: string; phone_number: string };
  /** Sent when a SIP leg connects. */
  'sip.leg_connected': MediaEventBase & { sip_leg_id: string; state?: import('./responses.js').SipLegState };
  /** Sent when a SIP leg ends. */
  'sip.leg_ended': MediaEventBase & { sip_leg_id: string; state?: import('./responses.js').SipLegState };

  // F06 calling lifecycle
  /** Sent to each invitee when a call session starts and they are invited. */
  'call.invited': MediaEventBase & { invite_id: string; invitee_id: string; deadline: string };
  /** Sent to all participants when an invitee accepts the call. */
  'call.accepted': MediaEventBase & { invite_id: string; invitee_id: string; participant_id: string };
  /** Sent to all participants when an invitee declines the call. */
  'call.declined': MediaEventBase & { invite_id: string; invitee_id: string; participant_id: string };
  /** Sent to all participants when a pending invite passes its ring deadline. */
  'call.missed': MediaEventBase & { invite_id: string; invitee_id: string };
  /** Sent to all participants when the call session is terminated before acceptance. */
  'call.cancelled': MediaEventBase;
}

export type MediaEventName = keyof MediaEventPayloadMap;

// Compile-time guard: the name list and the payload map must describe the same set.
type _EventListCoversMap = Exclude<MediaEventName, (typeof MEDIA_EVENT_NAMES)[number]> extends never ? true : never;
type _MapCoversEventList = Exclude<(typeof MEDIA_EVENT_NAMES)[number], MediaEventName> extends never ? true : never;
const _eventGuard: [_EventListCoversMap, _MapCoversEventList] = [true, true];
void _eventGuard;

/** A raw, undispatched frame delivered on a `media.<sessionId>` channel. */
export interface MediaRealtimeMessage {
  event: string;
  data: unknown;
}

export type MediaEventHandler<K extends MediaEventName = MediaEventName> = (payload: MediaEventPayloadMap[K]) => void;
export type MediaRawEventHandler = (message: MediaRealtimeMessage) => void;

/**
 * MediaRealtimeClient owns one WebSocket to the shared Realtime endpoint
 * (`/realtime`) and subscribes to `media.<sessionId>` channels. Media
 * channels are server-publish-only: clients receive, never publish.
 */
export class MediaRealtimeClient {
  private socket?: WebSocket;
  private connectPromise?: Promise<void>;
  private readonly subscribedChannels = new Set<string>();
  private readonly rawListeners = new Map<string, Set<MediaRawEventHandler>>();

  constructor(private readonly client: HttpClient) {}

  /** Fires `handler` for every event on the `media.<sessionId>` channel. */
  subscribe(sessionId: string, handler: MediaRawEventHandler): MediaUnsubscribe {
    const channel = `media.${sessionId}`;
    let set = this.rawListeners.get(channel);
    if (!set) {
      set = new Set();
      this.rawListeners.set(channel, set);
    }
    set.add(handler);
    void this.ensureSubscribed(channel).catch(() => undefined);
    return () => {
      set!.delete(handler);
    };
  }

  /** Fires `handler` only for `event` on the `media.<sessionId>` channel. */
  on<K extends MediaEventName>(sessionId: string, event: K, handler: MediaEventHandler<K>): MediaUnsubscribe {
    return this.subscribe(sessionId, (message) => {
      if (message.event === event) {
        handler(message.data as MediaEventPayloadMap[K]);
      }
    });
  }

  /** Delivers a frame to the registered listeners (used by the socket and by tests). */
  dispatch(channel: string, message: MediaRealtimeMessage): void {
    const set = this.rawListeners.get(channel);
    if (!set) return;
    for (const listener of Array.from(set)) {
      listener(message);
    }
  }

  /** Closes the WebSocket, if open, and clears every registered handler. */
  disconnect(): void {
    this.socket?.close();
    this.socket = undefined;
    this.connectPromise = undefined;
    this.subscribedChannels.clear();
    this.rawListeners.clear();
  }

  private async ensureSubscribed(channel: string): Promise<void> {
    await this.ensureConnected();
    if (!this.subscribedChannels.has(channel)) {
      this.subscribedChannels.add(channel);
      this.socket?.send(JSON.stringify({ type: 'subscribe', channel }));
    }
  }

  private ensureConnected(): Promise<void> {
    if (this.connectPromise) {
      return this.connectPromise;
    }
    this.connectPromise = new Promise<void>((resolve, reject) => {
      const Ctor = (globalThis as { WebSocket?: new (url: string) => WebSocket }).WebSocket;
      if (!Ctor) {
        reject(new Error('Media: no global `WebSocket` implementation is available for realtime events.'));
        return;
      }
      const socket = new Ctor(this.buildRealtimeUrl());
      this.socket = socket;

      socket.onopen = () => {
        for (const channel of this.subscribedChannels) {
          socket.send(JSON.stringify({ type: 'subscribe', channel }));
        }
        resolve();
      };

      socket.onmessage = (event: MessageEvent) => {
        const frame = parseEventFrame(event.data);
        if (!frame) return;
        this.dispatch(frame.channel, { event: frame.event, data: frame.data });
      };

      socket.onerror = () => {
        reject(new Error('Media: realtime connection failed.'));
      };

      socket.onclose = () => {
        this.connectPromise = undefined;
        this.socket = undefined;
      };
    });
    return this.connectPromise;
  }

  /** `ws(s)://…/v1/realtime?api_key=…&token=…` from the shared client's configuration. */
  private buildRealtimeUrl(): string {
    const wsUrl = this.client.resolveUrl('/realtime').replace(/^http/, 'ws');
    const params = new URLSearchParams();
    const apiKey = this.client.getApiKey();
    if (apiKey) params.set('api_key', apiKey);
    const token = this.client.getAccessToken();
    if (token) params.set('token', token);
    const qs = params.toString();
    return qs ? `${wsUrl}?${qs}` : wsUrl;
  }
}

function parseEventFrame(raw: unknown): { channel: string; event: string; data: unknown } | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as { type?: unknown; channel?: unknown; event?: unknown; data?: unknown };
    if (parsed && parsed.type === 'event' && typeof parsed.channel === 'string' && typeof parsed.event === 'string') {
      return { channel: parsed.channel, event: parsed.event, data: parsed.data };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * EventsModule — typed subscriptions to the canonical Media events
 * (contract §10). `on(sessionId, name, handler)` reaches every event in
 * `MEDIA_EVENT_NAMES`; the `on…` helpers cover the common ones.
 */
export class EventsModule {
  constructor(private readonly realtime: MediaRealtimeClient) {}

  subscribe(sessionId: string, handler: MediaRawEventHandler): MediaUnsubscribe {
    return this.realtime.subscribe(sessionId, handler);
  }

  on<K extends MediaEventName>(sessionId: string, event: K, handler: MediaEventHandler<K>): MediaUnsubscribe {
    return this.realtime.on(sessionId, event, handler);
  }

  /** Subscribes `handler` to several events at once. */
  onAny<K extends MediaEventName>(sessionId: string, events: readonly K[], handler: (payload: MediaEventPayloadMap[K], event: K) => void): MediaUnsubscribe {
    const offs = events.map((event) => this.realtime.on(sessionId, event, (payload) => handler(payload as MediaEventPayloadMap[K], event)));
    return () => offs.forEach((off) => off());
  }

  // Session
  onSessionStarted(sessionId: string, handler: MediaEventHandler<'session_started'>): MediaUnsubscribe {
    return this.on(sessionId, 'session_started', handler);
  }
  onSessionUpdated(sessionId: string, handler: MediaEventHandler<'session_updated'>): MediaUnsubscribe {
    return this.on(sessionId, 'session_updated', handler);
  }
  onSessionEnded(sessionId: string, handler: MediaEventHandler<'session_ended'>): MediaUnsubscribe {
    return this.on(sessionId, 'session_ended', handler);
  }
  onSessionArchived(sessionId: string, handler: MediaEventHandler<'session_archived'>): MediaUnsubscribe {
    return this.on(sessionId, 'session_archived', handler);
  }
  onRoomEmpty(sessionId: string, handler: MediaEventHandler<'room_empty'>): MediaUnsubscribe {
    return this.on(sessionId, 'room_empty', handler);
  }
  onHostLeft(sessionId: string, handler: MediaEventHandler<'host_left'>): MediaUnsubscribe {
    return this.on(sessionId, 'host_left', handler);
  }
  onHostReturned(sessionId: string, handler: MediaEventHandler<'host_returned'>): MediaUnsubscribe {
    return this.on(sessionId, 'host_returned', handler);
  }

  // Participants
  onParticipantJoined(sessionId: string, handler: MediaEventHandler<'participant_joined'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_joined', handler);
  }
  onParticipantLeft(sessionId: string, handler: MediaEventHandler<'participant_left'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_left', handler);
  }
  onParticipantReconnected(sessionId: string, handler: MediaEventHandler<'participant_reconnected'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_reconnected', handler);
  }
  onKicked(sessionId: string, handler: MediaEventHandler<'participant_kicked'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_kicked', handler);
  }
  onBanned(sessionId: string, handler: MediaEventHandler<'participant_banned'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_banned', handler);
  }
  onMediaStateChanged(sessionId: string, handler: MediaEventHandler<'participant_media_state_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_media_state_changed', handler);
  }
  onSpeakingChanged(sessionId: string, handler: MediaEventHandler<'participant_speaking_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_speaking_changed', handler);
  }
  onParticipantStateChanged(sessionId: string, handler: MediaEventHandler<'participant_state_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_state_changed', handler);
  }
  onRoleChanged(sessionId: string, handler: MediaEventHandler<'participant_role_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_role_changed', handler);
  }

  // Moderation (session moderation + voice-room moderation share the mute helpers)
  /** `participant_muted` (session moderation) or `voice.muted` (voice rooms). */
  onMuted(sessionId: string, handler: (payload: MediaEventPayloadMap['participant_muted' | 'voice.muted']) => void): MediaUnsubscribe {
    return this.onAny(sessionId, ['participant_muted', 'voice.muted'] as const, handler);
  }
  /** `participant_unmuted` or `voice.unmuted`. */
  onUnmuted(sessionId: string, handler: (payload: MediaEventPayloadMap['participant_unmuted' | 'voice.unmuted']) => void): MediaUnsubscribe {
    return this.onAny(sessionId, ['participant_unmuted', 'voice.unmuted'] as const, handler);
  }
  onForceMuted(sessionId: string, handler: MediaEventHandler<'participant_force_muted'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_force_muted', handler);
  }
  onForceMuteCleared(sessionId: string, handler: MediaEventHandler<'participant_force_mute_cleared'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_force_mute_cleared', handler);
  }
  onVideoHidden(sessionId: string, handler: MediaEventHandler<'participant_video_hidden'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_video_hidden', handler);
  }
  onVideoShown(sessionId: string, handler: MediaEventHandler<'participant_video_visible'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_video_visible', handler);
  }
  onPinned(sessionId: string, handler: MediaEventHandler<'participant_pinned'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_pinned', handler);
  }
  onUnpinned(sessionId: string, handler: MediaEventHandler<'participant_unpinned'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_unpinned', handler);
  }
  onSpotlightOn(sessionId: string, handler: MediaEventHandler<'participant_spotlighted'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_spotlighted', handler);
  }
  onSpotlightOff(sessionId: string, handler: MediaEventHandler<'participant_unspotlighted'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_unspotlighted', handler);
  }

  // Stage & permissions
  onStageRequested(sessionId: string, handler: MediaEventHandler<'participant_requested_stage'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_requested_stage', handler);
  }
  onRequestCancelled(sessionId: string, handler: MediaEventHandler<'participant_cancelled_request'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_cancelled_request', handler);
  }
  onStageApproved(sessionId: string, handler: MediaEventHandler<'participant_stage_approved'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_stage_approved', handler);
  }
  onStageRejected(sessionId: string, handler: MediaEventHandler<'participant_stage_rejected'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_stage_rejected', handler);
  }
  onInvitedToStage(sessionId: string, handler: MediaEventHandler<'participant_invited_to_stage'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_invited_to_stage', handler);
  }
  onStageInviteAccepted(sessionId: string, handler: MediaEventHandler<'participant_invite_accepted'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_invite_accepted', handler);
  }
  onStageInviteDeclined(sessionId: string, handler: MediaEventHandler<'participant_invite_declined'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_invite_declined', handler);
  }
  onRemovedFromStage(sessionId: string, handler: MediaEventHandler<'participant_removed_stage'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_removed_stage', handler);
  }
  onPromoted(sessionId: string, handler: MediaEventHandler<'participant_promoted'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_promoted', handler);
  }
  onDemoted(sessionId: string, handler: MediaEventHandler<'participant_demoted'>): MediaUnsubscribe {
    return this.on(sessionId, 'participant_demoted', handler);
  }
  onCameraRequested(sessionId: string, handler: MediaEventHandler<'camera_requested'>): MediaUnsubscribe {
    return this.on(sessionId, 'camera_requested', handler);
  }
  onMicrophoneRequested(sessionId: string, handler: MediaEventHandler<'microphone_requested'>): MediaUnsubscribe {
    return this.on(sessionId, 'microphone_requested', handler);
  }
  onScreenRequested(sessionId: string, handler: MediaEventHandler<'screen_requested'>): MediaUnsubscribe {
    return this.on(sessionId, 'screen_requested', handler);
  }
  onCameraPermissionGranted(sessionId: string, handler: MediaEventHandler<'camera_permission_granted'>): MediaUnsubscribe {
    return this.on(sessionId, 'camera_permission_granted', handler);
  }
  onCameraPermissionRevoked(sessionId: string, handler: MediaEventHandler<'camera_permission_revoked'>): MediaUnsubscribe {
    return this.on(sessionId, 'camera_permission_revoked', handler);
  }
  onCameraPermissionRejected(sessionId: string, handler: MediaEventHandler<'camera_permission_rejected'>): MediaUnsubscribe {
    return this.on(sessionId, 'camera_permission_rejected', handler);
  }
  onMicrophonePermissionGranted(sessionId: string, handler: MediaEventHandler<'microphone_permission_granted'>): MediaUnsubscribe {
    return this.on(sessionId, 'microphone_permission_granted', handler);
  }
  onMicrophonePermissionRevoked(sessionId: string, handler: MediaEventHandler<'microphone_permission_revoked'>): MediaUnsubscribe {
    return this.on(sessionId, 'microphone_permission_revoked', handler);
  }
  onMicrophonePermissionRejected(sessionId: string, handler: MediaEventHandler<'microphone_permission_rejected'>): MediaUnsubscribe {
    return this.on(sessionId, 'microphone_permission_rejected', handler);
  }
  onScreenPermissionGranted(sessionId: string, handler: MediaEventHandler<'screen_permission_granted'>): MediaUnsubscribe {
    return this.on(sessionId, 'screen_permission_granted', handler);
  }
  onScreenPermissionRevoked(sessionId: string, handler: MediaEventHandler<'screen_permission_revoked'>): MediaUnsubscribe {
    return this.on(sessionId, 'screen_permission_revoked', handler);
  }
  onScreenPermissionRejected(sessionId: string, handler: MediaEventHandler<'screen_permission_rejected'>): MediaUnsubscribe {
    return this.on(sessionId, 'screen_permission_rejected', handler);
  }
  onScreenStarted(sessionId: string, handler: MediaEventHandler<'screen_share_started'>): MediaUnsubscribe {
    return this.on(sessionId, 'screen_share_started', handler);
  }
  onScreenStopped(sessionId: string, handler: MediaEventHandler<'screen_share_stopped'>): MediaUnsubscribe {
    return this.on(sessionId, 'screen_share_stopped', handler);
  }

  // Voice
  onVoiceRoomStarted(sessionId: string, handler: MediaEventHandler<'voice_room.started'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice_room.started', handler);
  }
  onVoiceRoomUpdated(sessionId: string, handler: MediaEventHandler<'voice_room.updated'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice_room.updated', handler);
  }
  onVoiceParticipantJoined(sessionId: string, handler: MediaEventHandler<'voice.participant_joined'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.participant_joined', handler);
  }
  onHandRaised(sessionId: string, handler: MediaEventHandler<'voice.hand_raised'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.hand_raised', handler);
  }
  onHandLowered(sessionId: string, handler: MediaEventHandler<'voice.hand_lowered'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.hand_lowered', handler);
  }
  onSpeakerPromoted(sessionId: string, handler: MediaEventHandler<'voice.speaker_promoted'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.speaker_promoted', handler);
  }
  onSpeakerRemoved(sessionId: string, handler: MediaEventHandler<'voice.speaker_removed'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.speaker_removed', handler);
  }
  onVoiceHostChanged(sessionId: string, handler: MediaEventHandler<'voice.host_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.host_changed', handler);
  }
  onModeratorAdded(sessionId: string, handler: MediaEventHandler<'voice.moderator_added'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.moderator_added', handler);
  }
  onModeratorRemoved(sessionId: string, handler: MediaEventHandler<'voice.moderator_removed'>): MediaUnsubscribe {
    return this.on(sessionId, 'voice.moderator_removed', handler);
  }

  // Waiting room / breakout / attendance / speaker queue
  onWaitingRoomUpdated(
    sessionId: string,
    handler: (
      payload: MediaEventPayloadMap['waiting.participant_joined' | 'waiting.admitted' | 'waiting.rejected' | 'waiting.banned'],
      event: 'waiting.participant_joined' | 'waiting.admitted' | 'waiting.rejected' | 'waiting.banned'
    ) => void
  ): MediaUnsubscribe {
    return this.onAny(sessionId, ['waiting.participant_joined', 'waiting.admitted', 'waiting.rejected', 'waiting.banned'] as const, handler);
  }
  onAdmitted(sessionId: string, handler: MediaEventHandler<'waiting.admitted'>): MediaUnsubscribe {
    return this.on(sessionId, 'waiting.admitted', handler);
  }
  onBreakoutUpdated(
    sessionId: string,
    handler: (
      payload: MediaEventPayloadMap['breakout.created' | 'breakout.updated' | 'breakout.closed' | 'breakout.deleted'],
      event: 'breakout.created' | 'breakout.updated' | 'breakout.closed' | 'breakout.deleted'
    ) => void
  ): MediaUnsubscribe {
    return this.onAny(sessionId, ['breakout.created', 'breakout.updated', 'breakout.closed', 'breakout.deleted'] as const, handler);
  }
  /** `breakout.participant_joined` / `breakout.participant_left`. */
  onBreakoutParticipantMoved(
    sessionId: string,
    handler: (
      payload: MediaEventPayloadMap['breakout.participant_joined' | 'breakout.participant_left'],
      event: 'breakout.participant_joined' | 'breakout.participant_left'
    ) => void
  ): MediaUnsubscribe {
    return this.onAny(sessionId, ['breakout.participant_joined', 'breakout.participant_left'] as const, handler);
  }
  onAttendanceUpdated(
    sessionId: string,
    handler: (payload: MediaEventPayloadMap['attendance.joined' | 'attendance.left'], event: 'attendance.joined' | 'attendance.left') => void
  ): MediaUnsubscribe {
    return this.onAny(sessionId, ['attendance.joined', 'attendance.left'] as const, handler);
  }
  onSpeakerQueueUpdated(sessionId: string, handler: MediaEventHandler<'speaker_queue.updated'>): MediaUnsubscribe {
    return this.on(sessionId, 'speaker_queue.updated', handler);
  }
  onSpeakerQueuePromoted(sessionId: string, handler: MediaEventHandler<'speaker_queue.promoted'>): MediaUnsubscribe {
    return this.on(sessionId, 'speaker_queue.promoted', handler);
  }
  onSpeakerQueueDone(sessionId: string, handler: MediaEventHandler<'speaker_queue.done'>): MediaUnsubscribe {
    return this.on(sessionId, 'speaker_queue.done', handler);
  }

  // ── F05 opt-in succession ─────────────────────────────────────────────

  /** Fires when this participant is offered the host role (succession.offered). */
  onSuccessionOffered(sessionId: string, handler: MediaEventHandler<'succession.offered'>): MediaUnsubscribe {
    return this.on(sessionId, 'succession.offered', handler);
  }
  /** Fires when a succession offer is accepted and a new host is set (succession.accepted). */
  onSuccessionAccepted(sessionId: string, handler: MediaEventHandler<'succession.accepted'>): MediaUnsubscribe {
    return this.on(sessionId, 'succession.accepted', handler);
  }
  /** Fires when a succession offer is declined (succession.declined). */
  onSuccessionDeclined(sessionId: string, handler: MediaEventHandler<'succession.declined'>): MediaUnsubscribe {
    return this.on(sessionId, 'succession.declined', handler);
  }

  // ── F06 calling lifecycle ─────────────────────────────────────────────

  /** Fires when this participant receives a ring invitation (call.invited). */
  onCallInvited(sessionId: string, handler: MediaEventHandler<'call.invited'>): MediaUnsubscribe {
    return this.on(sessionId, 'call.invited', handler);
  }
  /** Fires when an invitee accepts the call (call.accepted). */
  onCallAccepted(sessionId: string, handler: MediaEventHandler<'call.accepted'>): MediaUnsubscribe {
    return this.on(sessionId, 'call.accepted', handler);
  }
  /** Fires when an invitee declines the call (call.declined). */
  onCallDeclined(sessionId: string, handler: MediaEventHandler<'call.declined'>): MediaUnsubscribe {
    return this.on(sessionId, 'call.declined', handler);
  }
  /** Fires when a pending invite passes its ring deadline (call.missed). */
  onCallMissed(sessionId: string, handler: MediaEventHandler<'call.missed'>): MediaUnsubscribe {
    return this.on(sessionId, 'call.missed', handler);
  }
  /** Fires when the call session is terminated before acceptance (call.cancelled). */
  onCallCancelled(sessionId: string, handler: MediaEventHandler<'call.cancelled'>): MediaUnsubscribe {
    return this.on(sessionId, 'call.cancelled', handler);
  }

  // ── F09 Recording consent and processing jobs ────────────────────────────
  /** Fires when a participant's recording consent is requested. */
  onConsentRequested(sessionId: string, handler: MediaEventHandler<'recording.consent_requested'>): MediaUnsubscribe {
    return this.on(sessionId, 'recording.consent_requested', handler);
  }
  /** Fires when a participant's recording consent changes. */
  onConsentUpdated(sessionId: string, handler: MediaEventHandler<'recording.consent_updated'>): MediaUnsubscribe {
    return this.on(sessionId, 'recording.consent_updated', handler);
  }
  /** Fires when server-side recording starts. */
  onRecordingStarted(sessionId: string, handler: MediaEventHandler<'recording.started'>): MediaUnsubscribe {
    return this.on(sessionId, 'recording.started', handler);
  }
  /** Fires when server-side recording stops. */
  onRecordingStopped(sessionId: string, handler: MediaEventHandler<'recording.stopped'>): MediaUnsubscribe {
    return this.on(sessionId, 'recording.stopped', handler);
  }
  /** Fires when a processing job is created. */
  onJobCreated(sessionId: string, handler: MediaEventHandler<'job.created'>): MediaUnsubscribe {
    return this.on(sessionId, 'job.created', handler);
  }
  /** Fires when a processing job changes state. */
  onJobStateChanged(sessionId: string, handler: MediaEventHandler<'job.state_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'job.state_changed', handler);
  }
  /** Fires when a processing job finishes successfully. */
  onJobDone(sessionId: string, handler: MediaEventHandler<'job.done'>): MediaUnsubscribe {
    return this.on(sessionId, 'job.done', handler);
  }
  /** Fires when a processing job fails. */
  onJobFailed(sessionId: string, handler: MediaEventHandler<'job.failed'>): MediaUnsubscribe {
    return this.on(sessionId, 'job.failed', handler);
  }

  // ── F10 Viewer leases ────────────────────────────────────────────────────
  /** Fires ~10 s before a viewer lease expires so clients can renew. */
  onViewerLeaseExpiring(sessionId: string, handler: MediaEventHandler<'viewer.lease_expiring'>): MediaUnsubscribe {
    return this.on(sessionId, 'viewer.lease_expiring', handler);
  }

  // F12 E2EE key announcement

  /** Fires when a participant announces their initial public key (epoch=0). */
  onE2EEKeyAnnounced(sessionId: string, handler: MediaEventHandler<'e2ee.key_announced'>): MediaUnsubscribe {
    return this.on(sessionId, 'e2ee.key_announced', handler);
  }

  /** Fires when a participant rekeys (epoch > 0). */
  onE2EEEpochChanged(sessionId: string, handler: MediaEventHandler<'e2ee.epoch_changed'>): MediaUnsubscribe {
    return this.on(sessionId, 'e2ee.epoch_changed', handler);
  }

  // ── F12 RTMP ingest ──────────────────────────────────────────────────────
  /** Fires when an RTMP source starts streaming live. */
  onRtmpSourceLive(sessionId: string, handler: MediaEventHandler<'rtmp.source_live'>): MediaUnsubscribe {
    return this.on(sessionId, 'rtmp.source_live', handler);
  }
  /** Fires when an RTMP source stops streaming. */
  onRtmpSourceEnded(sessionId: string, handler: MediaEventHandler<'rtmp.source_ended'>): MediaUnsubscribe {
    return this.on(sessionId, 'rtmp.source_ended', handler);
  }

  // ── F12 AI pipeline ──────────────────────────────────────────────────────
  /** Fires when an AI pipeline job is created. */
  onAIJobRequested(sessionId: string, handler: MediaEventHandler<'ai.job_requested'>): MediaUnsubscribe {
    return this.on(sessionId, 'ai.job_requested', handler);
  }
  /** Fires when an AI pipeline job is cancelled. */
  onAIJobCancelled(sessionId: string, handler: MediaEventHandler<'ai.job_cancelled'>): MediaUnsubscribe {
    return this.on(sessionId, 'ai.job_cancelled', handler);
  }
  /** Fires when an AI pipeline job completes. */
  onAIJobCompleted(sessionId: string, handler: MediaEventHandler<'ai.job_completed'>): MediaUnsubscribe {
    return this.on(sessionId, 'ai.job_completed', handler);
  }
  /** Fires when an AI pipeline job fails. */
  onAIJobFailed(sessionId: string, handler: MediaEventHandler<'ai.job_failed'>): MediaUnsubscribe {
    return this.on(sessionId, 'ai.job_failed', handler);
  }

  // ── F12 SIP telephony ────────────────────────────────────────────────────
  /** Fires when a SIP leg starts dialing. */
  onSipLegDialing(sessionId: string, handler: MediaEventHandler<'sip.leg_dialing'>): MediaUnsubscribe {
    return this.on(sessionId, 'sip.leg_dialing', handler);
  }
  /** Fires when a SIP leg connects. */
  onSipLegConnected(sessionId: string, handler: MediaEventHandler<'sip.leg_connected'>): MediaUnsubscribe {
    return this.on(sessionId, 'sip.leg_connected', handler);
  }
  /** Fires when a SIP leg ends. */
  onSipLegEnded(sessionId: string, handler: MediaEventHandler<'sip.leg_ended'>): MediaUnsubscribe {
    return this.on(sessionId, 'sip.leg_ended', handler);
  }

  disconnect(): void {
    this.realtime.disconnect();
  }
}
