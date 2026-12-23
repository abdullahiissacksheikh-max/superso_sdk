import { HttpClient } from '../client/index.js';
import { SdkModule } from '../interfaces/index.js';
import { MediaAnalyticsModule } from './analytics.js';
import { AttendanceModule } from './attendance.js';
import { BreakoutRoomsModule } from './breakout-rooms.js';
import { MediaAIModule } from './ai.js';
import { E2EEModule } from './e2ee.js';
import { RtmpModule } from './rtmp.js';
import { SipModule } from './sip.js';
import { EventsModule, MediaEventHandler, MediaRawEventHandler, MediaRealtimeClient, MediaUnsubscribe } from './events.js';
import { ModerationModule } from './moderation.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { ParticipantsModule } from './participants.js';
import { PermissionsModule } from './permissions.js';
import { PublishersModule } from './publishers.js';
import { SessionsModule } from './sessions.js';
import { SettingsModule } from './settings.js';
import { SpeakerQueueModule } from './speaker-queue.js';
import { SpeakersModule } from './speakers.js';
import { SubscribersModule } from './subscribers.js';
import { TelemetryModule } from './telemetry.js';
import { UsageModule } from './usage.js';
import { VoiceRoomsModule } from './voice-rooms.js';
import { WaitingRoomModule } from './waiting-room.js';
import { WebSocketModule } from './websocket.js';

/**
 * MediaModule — composition root of the Superso Media SDK (contract v0.4.0,
 * SDK router `/v1/media`). Every submodule shares the one `HttpClient`
 * (base URL, `x-api-key`, `Authorization: Bearer`) and one
 * `ParticipantTokenStore`:
 *
 *   const { participant, admission } = await media.sessions.join(sessionId, { display_name: 'Ada' })
 *   // token stored → self-service calls and signaling prove the participant automatically
 *   await media.participants.updateMediaState(sessionId, participant.id, { microphone_enabled: true })
 *   const pub = await media.publishers.join(sessionId)
 *   pub.onReady(({ iceServers, mediaConstraints }) => { ... })
 *   media.events.onParticipantJoined(sessionId, (e) => { ... })
 *
 * Host actions (moderation, waiting room decisions, breakout management,
 * speaker-queue control, attendance, permission requests/audit) additionally
 * require an end-user access token (`superso.setAccessToken()`) whose user is
 * a privileged participant of the session; failures raise
 * `HostAuthorizationError` (MEDIA_NOT_HOST / MEDIA_INSUFFICIENT_RANK).
 */
export class MediaModule implements SdkModule {
  /** Participant tokens issued by `join()` / signaling `ready` (in memory; persist with `get()`/`set()` if needed). */
  readonly participantTokens: ParticipantTokenStore;
  readonly sessions: SessionsModule;
  readonly participants: ParticipantsModule;
  readonly voiceRooms: VoiceRoomsModule;
  readonly telemetry: TelemetryModule;
  readonly usage: UsageModule;
  readonly analytics: MediaAnalyticsModule;
  readonly settings: SettingsModule;
  readonly moderation: ModerationModule;
  readonly permissions: PermissionsModule;
  readonly breakoutRooms: BreakoutRoomsModule;
  readonly waitingRoom: WaitingRoomModule;
  readonly speakerQueue: SpeakerQueueModule;
  readonly attendance: AttendanceModule;
  readonly speakers: SpeakersModule;
  readonly publishers: PublishersModule;
  readonly subscribers: SubscribersModule;
  readonly websocket: WebSocketModule;
  readonly events: EventsModule;
  /** F12 — E2EE key announcement (server is zero-knowledge relay). */
  readonly e2ee: E2EEModule;
  /** F12 — RTMP ingest source management. */
  readonly rtmp: RtmpModule;
  /** F12 — AI media pipeline job management. */
  readonly ai: MediaAIModule;
  /** F12 — SIP/PSTN telephony call leg management. */
  readonly sip: SipModule;

  private readonly realtimeClient: MediaRealtimeClient;

  constructor(readonly client: HttpClient) {
    const tokens = new ParticipantTokenStore();
    this.participantTokens = tokens;
    this.sessions = new SessionsModule(client, tokens);
    this.participants = new ParticipantsModule(client, tokens);
    this.voiceRooms = new VoiceRoomsModule(client, tokens);
    this.telemetry = new TelemetryModule(client, tokens);
    this.usage = new UsageModule(client);
    this.analytics = new MediaAnalyticsModule(client);
    this.settings = new SettingsModule(client);
    this.moderation = new ModerationModule(client);
    this.permissions = new PermissionsModule(client, tokens);
    this.breakoutRooms = new BreakoutRoomsModule(client);
    this.waitingRoom = new WaitingRoomModule(client, tokens);
    this.speakerQueue = new SpeakerQueueModule(client, tokens);
    this.attendance = new AttendanceModule(client);
    this.speakers = new SpeakersModule(client);
    this.publishers = new PublishersModule(client, tokens, this.permissions);
    this.subscribers = new SubscribersModule(client, tokens);
    this.websocket = new WebSocketModule(client, tokens);

    this.realtimeClient = new MediaRealtimeClient(client);
    this.events = new EventsModule(this.realtimeClient);
    this.e2ee = new E2EEModule(client);
    this.rtmp = new RtmpModule(client, tokens);
    this.ai = new MediaAIModule(client, tokens);
    this.sip = new SipModule(client, tokens);
  }

  // ── Shortcuts to the most common event subscriptions ──────────────────

  onParticipantJoined(sessionId: string, handler: MediaEventHandler<'participant_joined'>): MediaUnsubscribe {
    return this.events.onParticipantJoined(sessionId, handler);
  }

  onParticipantLeft(sessionId: string, handler: MediaEventHandler<'participant_left'>): MediaUnsubscribe {
    return this.events.onParticipantLeft(sessionId, handler);
  }

  onSessionStarted(sessionId: string, handler: MediaEventHandler<'session_started'>): MediaUnsubscribe {
    return this.events.onSessionStarted(sessionId, handler);
  }

  onSessionEnded(sessionId: string, handler: MediaEventHandler<'session_ended'>): MediaUnsubscribe {
    return this.events.onSessionEnded(sessionId, handler);
  }

  onMuted(sessionId: string, handler: Parameters<EventsModule['onMuted']>[1]): MediaUnsubscribe {
    return this.events.onMuted(sessionId, handler);
  }

  /** Fires whenever `media.websocket`'s signaling connection closes. */
  onWebSocketClosed(handler: Parameters<WebSocketModule['onClose']>[0]): MediaUnsubscribe {
    return this.websocket.onClose(handler);
  }

  /** Every frame on the `media.<sessionId>` channel, regardless of name. */
  subscribe(sessionId: string, handler: MediaRawEventHandler): MediaUnsubscribe {
    return this.events.subscribe(sessionId, handler);
  }

  /** Closes the shared realtime-events WebSocket (signaling connections are independent). */
  disconnectRealtime(): void {
    this.events.disconnect();
  }
}
