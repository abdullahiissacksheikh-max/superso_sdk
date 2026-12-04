import { HttpClient } from '../client/index.js';
import { buildQueryString } from '../utils/index.js';
import { MediaConnectionState, SignalingRole, TrackLabelSource } from './enums.js';
import { WebSocketError } from './errors.js';
import { MediaUnsubscribe, SimpleEmitter } from './events.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { candidateOf, ClientSignalingMessage, decodeSignalingMessage, encodeSignalingMessage, sdpOf, ServerSignalingMessage } from './signaling.js';
import { IceCandidatePayload, IceServerConfig, MediaConnectionInfo, MediaConstraints, SessionDescriptionPayload } from './types.js';
import { createMediaSocket, MEDIA_SOCKET_READY_STATE, MediaSocketLike } from './websocket.js';

const DEFAULT_BASE_RECONNECT_DELAY_MS = 100;
const DEFAULT_MAX_RECONNECT_DELAY_MS = 30_000;
const DEFAULT_MAX_RECONNECT_ATTEMPTS = 10;
/** Contract §6: the server idles out a socket after `connection_timeout_sec` (≥ 15 s) without frames; SDKs ping every 15 s. */
const PING_INTERVAL_MS = 15_000;

/** Disconnect codes after which the SDK never reconnects. */
export const MEDIA_TERMINAL_DISCONNECT_CODES = ['MEDIA_KICKED', 'MEDIA_BANNED', 'MEDIA_SESSION_ENDED', 'MEDIA_LEFT', 'MEDIA_SUPERSEDED'] as const;

/** Options of `MediaConnection.connect()` / `media.websocket.connect()`. */
export interface MediaConnectOptions {
  role: SignalingRole;
  /**
   * Participant proof. Defaults to the token stored for this session by
   * `sessions.join()` / `voiceRooms.join()` (or a previous `ready` frame).
   * Without any token the server performs an implicit join (refused with
   * MEDIA_WAITING_ROOM_REQUIRED on waiting-room sessions).
   */
  participantToken?: string;
  /** Breakout room to connect to. Defaults to the room stored from the join response / previous routing. */
  breakoutRoomId?: string;
  /** Guest display name (implicit join only). */
  displayName?: string;
  platform?: string;
  sdkVersion?: string;
  appVersion?: string;
  networkType?: string;
  /** Reconnect automatically per the contract rules (default `true`). */
  autoReconnect?: boolean;
}

/** Tuning of the reconnect backoff (mainly for tests). */
export interface MediaConnectionTuning {
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  maxReconnectAttempts?: number;
}

/** Outcome of a signaling close, per contract §6/§14. */
export type MediaReconnectDecision =
  | { reconnect: false }
  | {
      reconnect: true;
      /** `true` → reconnect immediately (server-driven re-routing), `false` → exponential backoff. */
      immediate: boolean;
      /** `same` keeps the current room, `breakout` switches to `breakoutRoomId`, `main` drops the breakout room. */
      route: 'same' | 'breakout' | 'main';
      breakoutRoomId?: string;
    };

/**
 * Pure reconnect policy of the signaling socket:
 *  - never after MEDIA_KICKED / MEDIA_BANNED / MEDIA_SESSION_ENDED / MEDIA_LEFT / MEDIA_SUPERSEDED
 *    (SUPERSEDED: a newer connection of the same participant replaced this one);
 *  - MEDIA_PUBLISH_REVOKED: a publisher does not reconnect (subscribers do);
 *  - MEDIA_BREAKOUT_MOVED: reconnect at once with `breakout_room_id = reason`;
 *  - MEDIA_BREAKOUT_CLOSED: reconnect at once to the main room;
 *  - MEDIA_CONNECTION_TIMEOUT, a network drop (no code) or any other code:
 *    reconnect with exponential backoff, re-using the participant token.
 */
export function mediaReconnectDecision(code: string | undefined, role: SignalingRole, reason?: string): MediaReconnectDecision {
  if (code && (MEDIA_TERMINAL_DISCONNECT_CODES as readonly string[]).includes(code)) return { reconnect: false };
  if (code === 'MEDIA_PUBLISH_REVOKED') {
    return role === 'publisher' ? { reconnect: false } : { reconnect: true, immediate: false, route: 'same' };
  }
  if (code === 'MEDIA_BREAKOUT_MOVED') {
    return reason ? { reconnect: true, immediate: true, route: 'breakout', breakoutRoomId: reason } : { reconnect: true, immediate: true, route: 'same' };
  }
  if (code === 'MEDIA_BREAKOUT_CLOSED') return { reconnect: true, immediate: true, route: 'main' };
  return { reconnect: true, immediate: false, route: 'same' };
}

/** Suffix the SFU appends to a participant id to form the msid of their screen-share stream. */
export const MEDIA_SCREEN_STREAM_SUFFIX = '-screen';

/** Who owns a remote track, decoded from its MediaStream id. */
export interface RemoteStreamIdentity {
  /** The publishing participant (`participant.id`, stable across leave/rejoin). */
  participantId: string;
  /** `'screen'` for the screen-share stream, `'main'` for camera + microphone. */
  stream: 'main' | 'screen';
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Identity travels with the media: the SFU rewrites the MediaStream id (SDP
 * msid) of every forwarded track to the PUBLISHER'S PARTICIPANT ID — camera
 * and microphone arrive in stream `<participant_id>`, a screen share in
 * `<participant_id>-screen`. The random stream id the publishing browser
 * chose is never forwarded. So on the subscriber `RTCPeerConnection`:
 *
 * ```ts
 * pc.ontrack = (e) => {
 *   const who = parseRemoteStreamId(e.streams[0]?.id);
 *   if (who) renderTile(who.participantId, who.stream, e.track);
 * };
 * ```
 *
 * resolves the owner from `ontrack` alone — no REST lookup, no event race,
 * and no stale mapping after a leave/rejoin (the participant id is stable;
 * browser track/stream ids are not). Pair it with `participants.get()` or the
 * `participant_joined` / `participant_reconnected` realtime events (which
 * carry the Auth-resolved `display_name`) to label the tile.
 *
 * Returns `null` for anything that is not a Superso SFU stream id.
 */
export function parseRemoteStreamId(streamId: string | undefined | null): RemoteStreamIdentity | null {
  if (!streamId) return null;
  if (streamId.endsWith(MEDIA_SCREEN_STREAM_SUFFIX)) {
    const id = streamId.slice(0, -MEDIA_SCREEN_STREAM_SUFFIX.length);
    return UUID_RE.test(id) ? { participantId: id.toLowerCase(), stream: 'screen' } : null;
  }
  return UUID_RE.test(streamId) ? { participantId: streamId.toLowerCase(), stream: 'main' } : null;
}

/** `ready` frame, camel-cased. */
export interface MediaReadyInfo {
  role: SignalingRole;
  iceServers: IceServerConfig[];
  sessionId: string;
  participantId: string;
  participantToken: string;
  breakoutRoomId?: string;
  /** Client capture/encoding hints (contract §6) — apply to getUserMedia / RTCRtpSender; single layer only (no simulcast). */
  mediaConstraints?: MediaConstraints;
}

export interface MediaConnectionEventMap {
  open: undefined;
  /** Socket closed. `disconnectCode` is the server's Media code (from the `disconnect` frame or close code 4000). */
  close: { code?: number; reason?: string; disconnectCode?: string };
  error: WebSocketError;
  /** Server-initiated close announced by a `disconnect {code, reason}` frame. */
  disconnect: { code: string; reason: string };
  /** The server ended this connection for good (kicked, banned, session ended, left, publish revoked for a publisher). */
  terminated: { code: string; reason?: string };
  reconnecting: { attempt: number; delayMs: number; breakoutRoomId?: string };
  /** A dropped connection is open again. Renegotiate the RTCPeerConnection (ICE restart / new offer). */
  reconnected: undefined;
  /** Automatic reconnect gave up after `maxReconnectAttempts`. */
  reconnect_failed: { attempts: number };
  /** Connecting with neither a participant token nor an end-user token — the server records a new guest. */
  auth_missing: { sessionId: string; role: SignalingRole; reason: 'no_participant_proof' };
  ready: MediaReadyInfo;
  offer: SessionDescriptionPayload;
  answer: SessionDescriptionPayload;
  ice_candidate: IceCandidatePayload;
}

/**
 * MediaConnection — one signaling WebSocket `GET /v1/media/signal` (R key).
 * Builds the handshake URL from the shared `HttpClient` (base URL, `api_key`,
 * `token`) plus the stored participant token, exchanges
 * ready/offer/answer/ice_candidate/ping/track_info frames, and applies the
 * contract's reconnect rules (see `mediaReconnectDecision`).
 *
 * It does not own an `RTCPeerConnection` — the application creates it with
 * the `ready` frame's ICE servers and wires SDP/ICE through this class.
 */
export class MediaConnection {
  private readonly emitter = new SimpleEmitter<MediaConnectionEventMap>();
  private socket: MediaSocketLike | null = null;
  private state: MediaConnectionState = 'idle';
  private sessionId?: string;
  private options?: MediaConnectOptions;
  private participantToken?: string;
  private participantId?: string;
  private breakoutRoomId?: string;
  private constraints?: MediaConstraints;
  private explicitDisconnect = false;
  private reconnecting = false;
  private reconnectAttempts = 0;
  private lastDisconnectCode?: string;
  private pendingDisconnect?: { code: string; reason: string };
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;
  private readonly baseDelay: number;
  private readonly maxDelay: number;
  private readonly maxAttempts: number;

  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore = new ParticipantTokenStore(),
    tuning: MediaConnectionTuning = {}
  ) {
    this.baseDelay = tuning.baseReconnectDelayMs ?? DEFAULT_BASE_RECONNECT_DELAY_MS;
    this.maxDelay = tuning.maxReconnectDelayMs ?? DEFAULT_MAX_RECONNECT_DELAY_MS;
    this.maxAttempts = tuning.maxReconnectAttempts ?? DEFAULT_MAX_RECONNECT_ATTEMPTS;
  }

  connectionState(): MediaConnectionState {
    return this.state;
  }

  info(): MediaConnectionInfo {
    return {
      state: this.state,
      sessionId: this.sessionId,
      role: this.options?.role,
      participantId: this.participantId,
      breakoutRoomId: this.breakoutRoomId,
      reconnectAttempts: this.reconnectAttempts,
      lastDisconnectCode: this.lastDisconnectCode,
    };
  }

  isConnected(): boolean {
    return this.state === 'open';
  }

  /** Media constraints received in the last `ready` frame. */
  mediaConstraints(): MediaConstraints | undefined {
    return this.constraints;
  }

  /** Opens the signaling socket; resolves once the socket is open (the `ready` frame follows immediately). */
  connect(sessionId: string, roleOrOptions: SignalingRole | MediaConnectOptions): Promise<void> {
    const options: MediaConnectOptions = typeof roleOrOptions === 'string' ? { role: roleOrOptions } : { ...roleOrOptions };
    this.clearReconnectTimer();
    this.sessionId = sessionId;
    this.options = options;
    this.participantToken = options.participantToken ?? this.tokens.validToken(sessionId);
    this.breakoutRoomId = options.breakoutRoomId ?? this.tokens.get(sessionId)?.breakoutRoomId;
    this.explicitDisconnect = false;
    this.reconnecting = false;
    this.reconnectAttempts = 0;
    this.lastDisconnectCode = undefined;
    return this.open();
  }

  /** Closes the connection. No automatic reconnect follows an explicit disconnect(). */
  disconnect(): void {
    this.explicitDisconnect = true;
    this.reconnecting = false;
    this.clearReconnectTimer();
    this.stopPing();
    this.state = 'closed';
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'client disconnect');
  }

  sendOffer(sdp: string): void {
    this.send({ type: 'offer', data: { type: 'offer', sdp } });
  }

  sendAnswer(sdp: string): void {
    this.send({ type: 'answer', data: { type: 'answer', sdp } });
  }

  sendIceCandidate(candidate: IceCandidatePayload): void {
    this.send({ type: 'ice_candidate', data: candidate });
  }

  /**
   * `track_info {track_id, source}` — labels a published track so the SFU
   * applies the right policy (camera / microphone / screen). Send it for
   * every local track BEFORE the offer that adds the track (publisher only):
   * the forwarded stream id (`<participant_id>` vs `<participant_id>-screen`)
   * is fixed when the SFU receives the track, so a late label cannot move a
   * track between the main and screen streams.
   *
   * One publisher and one subscriber connection per participant: a newer
   * connection of the same role replaces the older one (`MEDIA_SUPERSEDED`,
   * terminal). Publish camera, microphone AND screen share on the same
   * publisher RTCPeerConnection; a second tab/device of the same user takes
   * over that user's media.
   */
  sendTrackInfo(trackId: string, source: TrackLabelSource): void {
    this.send({ type: 'track_info', track_id: trackId, source });
  }

  /** Reopens the socket (same room, same participant token) so the application can renegotiate with `iceRestart: true`. */
  restartIce(): Promise<void> {
    if (!this.sessionId || !this.options) {
      return Promise.reject(new WebSocketError('Media: cannot restart ICE before connect() has been called.'));
    }
    this.clearReconnectTimer();
    this.explicitDisconnect = true;
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'ice restart');
    this.explicitDisconnect = false;
    return this.open();
  }

  on<K extends keyof MediaConnectionEventMap>(event: K, handler: (payload: MediaConnectionEventMap[K]) => void): MediaUnsubscribe {
    return this.emitter.on(event, handler);
  }

  private send(message: ClientSignalingMessage): void {
    if (!this.socket || this.socket.readyState !== MEDIA_SOCKET_READY_STATE.OPEN) {
      throw new WebSocketError('Media: cannot send a signaling message while the connection is not open.');
    }
    this.socket.send(encodeSignalingMessage(message));
  }

  private open(): Promise<void> {
    this.state = 'connecting';
    return new Promise<void>((resolve, reject) => {
      let socket: MediaSocketLike;
      try {
        socket = createMediaSocket(this.buildUrl());
      } catch (err) {
        this.state = 'closed';
        const wsErr = err instanceof WebSocketError ? err : new WebSocketError(err instanceof Error ? err.message : 'Media: failed to open the signaling socket.');
        this.emitter.emit('error', wsErr);
        reject(wsErr);
        return;
      }
      this.socket = socket;
      let settled = false;
      // Set when the handshake failed and we finalised the attempt ourselves
      // from `error`: some runtimes (Node 22's WHATWG WebSocket on an HTTP
      // 403/404 upgrade response) fire `error` but never `close`, which used
      // to leave connect() pending forever and stall reconnects.
      let failedBeforeOpen = false;

      socket.onopen = () => {
        if (this.socket !== socket) return;
        const wasReconnecting = this.reconnecting;
        this.state = 'open';
        this.reconnecting = false;
        this.reconnectAttempts = 0;
        this.startPing();
        this.emitter.emit('open', undefined);
        if (wasReconnecting) this.emitter.emit('reconnected', undefined);
        settled = true;
        resolve();
      };

      socket.onmessage = (event) => {
        if (this.socket === socket) this.handleFrame(String(event.data));
      };

      socket.onerror = () => {
        if (this.socket !== socket) return;
        this.emitter.emit('error', new WebSocketError('Media: the signaling connection failed.'));
        if (!settled) {
          settled = true;
          failedBeforeOpen = true;
          try {
            socket.close();
          } catch {
            // already closing — nothing to release
          }
          reject(new WebSocketError('Media: the signaling connection was refused or closed before opening.'));
          this.handleClose({ code: 1006 }, false);
        }
      };

      socket.onclose = (event) => {
        if (failedBeforeOpen) return; // already finalised from onerror
        if (this.socket !== socket && this.socket !== null) return;
        const wasOpen = this.state === 'open';
        if (!settled) {
          settled = true;
          reject(new WebSocketError('Media: the signaling connection was refused or closed before opening.', event.reason || undefined));
        }
        this.handleClose(event, wasOpen);
      };
    });
  }

  private handleClose(event: { code?: number; reason?: string }, wasOpen: boolean): void {
    this.stopPing();
    this.socket = null;
    const pending = this.pendingDisconnect;
    this.pendingDisconnect = undefined;
    const code = pending?.code ?? (event.code === 4000 && event.reason ? event.reason : undefined);
    const reason = pending?.reason ?? event.reason;
    if (code) this.lastDisconnectCode = code;
    this.emitter.emit('close', { code: event.code, reason: event.reason, disconnectCode: code });

    if (this.explicitDisconnect) {
      this.state = 'closed';
      return;
    }
    // Initial connect failure: the caller sees the rejected promise.
    if (!wasOpen && !this.reconnecting) {
      this.state = 'closed';
      return;
    }
    const role = this.options?.role ?? 'subscriber';
    const decision = mediaReconnectDecision(code, role, reason);
    if (!decision.reconnect || this.options?.autoReconnect === false) {
      this.state = 'closed';
      this.reconnecting = false;
      if (code) this.emitter.emit('terminated', { code, reason });
      return;
    }
    if (decision.route === 'breakout') {
      this.breakoutRoomId = decision.breakoutRoomId;
      if (this.sessionId) this.tokens.setBreakoutRoom(this.sessionId, decision.breakoutRoomId);
    } else if (decision.route === 'main') {
      this.breakoutRoomId = undefined;
      if (this.sessionId) this.tokens.setBreakoutRoom(this.sessionId, undefined);
    }
    if (decision.immediate) this.reconnectAttempts = 0;
    this.scheduleReconnect(decision.immediate);
  }

  private handleFrame(raw: string): void {
    let message: ServerSignalingMessage;
    try {
      message = decodeSignalingMessage(raw);
    } catch (err) {
      this.emitter.emit('error', new WebSocketError(err instanceof Error ? err.message : 'Media: received a malformed signaling frame.'));
      return;
    }

    switch (message.type) {
      case 'ready': {
        this.participantId = message.participant_id;
        if (message.participant_token) this.participantToken = message.participant_token;
        this.breakoutRoomId = message.breakout_room_id || undefined;
        this.constraints = message.media_constraints;
        if (this.sessionId && message.participant_token && message.participant_id) {
          const prev = this.tokens.get(this.sessionId);
          this.tokens.set({
            sessionId: this.sessionId,
            participantId: message.participant_id,
            token: message.participant_token,
            expiresAt: prev && prev.participantId === message.participant_id && prev.token === message.participant_token ? prev.expiresAt : undefined,
            breakoutRoomId: this.breakoutRoomId,
          });
        }
        this.emitter.emit('ready', {
          role: message.role,
          iceServers: message.ice_servers ?? [],
          sessionId: message.session_id,
          participantId: message.participant_id,
          participantToken: message.participant_token,
          breakoutRoomId: this.breakoutRoomId,
          mediaConstraints: message.media_constraints,
        });
        break;
      }
      case 'offer':
      case 'answer':
        this.emitter.emit(message.type, sdpOf(message));
        break;
      case 'ice_candidate': {
        const c = candidateOf(message);
        if (c) this.emitter.emit('ice_candidate', c);
        break;
      }
      case 'disconnect':
        this.pendingDisconnect = { code: message.code, reason: message.reason };
        this.lastDisconnectCode = message.code;
        this.emitter.emit('disconnect', { code: message.code, reason: message.reason });
        break;
      case 'error':
        this.emitter.emit('error', new WebSocketError(message.error, message.code));
        break;
      case 'pong':
        break;
    }
  }

  private scheduleReconnect(immediate: boolean): void {
    if (this.reconnectAttempts >= this.maxAttempts) {
      this.state = 'closed';
      this.reconnecting = false;
      this.emitter.emit('reconnect_failed', { attempts: this.reconnectAttempts });
      return;
    }
    this.state = 'reconnecting';
    this.reconnecting = true;
    const delay = immediate ? 0 : Math.min(this.baseDelay * Math.pow(2, this.reconnectAttempts), this.maxDelay);
    this.reconnectAttempts += 1;
    const attempt = this.reconnectAttempts;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (this.explicitDisconnect) return;
      this.emitter.emit('reconnecting', { attempt, delayMs: delay, breakoutRoomId: this.breakoutRoomId });
      // A failed attempt closes the socket → handleClose() schedules the next one.
      this.open().catch(() => undefined);
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.socket && this.socket.readyState === MEDIA_SOCKET_READY_STATE.OPEN) {
        this.socket.send(encodeSignalingMessage({ type: 'ping' }));
      }
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
  }

  /**
   * `ws(s)://…/v1/media/signal?session_id&role&participant_token&token&breakout_room_id&display_name&platform&sdk_version&app_version&network_type&api_key`.
   * Resolved on every (re)connect, so the current access token and the
   * latest participant token / breakout room are always used.
   */
  buildUrl(): string {
    if (!this.sessionId || !this.options) {
      throw new WebSocketError('Media: cannot open the signaling socket before connect() has been called.');
    }
    const wsUrl = this.client.resolveUrl('/media/signal').replace(/^http/, 'ws');
    const token = this.client.getAccessToken();
    if (!token && !this.participantToken) {
      this.emitter.emit('auth_missing', { sessionId: this.sessionId, role: this.options.role, reason: 'no_participant_proof' });
    }
    const query = buildQueryString({
      session_id: this.sessionId,
      role: this.options.role,
      participant_token: this.participantToken,
      token,
      breakout_room_id: this.breakoutRoomId,
      display_name: this.options.displayName,
      platform: this.options.platform,
      sdk_version: this.options.sdkVersion,
      app_version: this.options.appVersion,
      network_type: this.options.networkType,
      api_key: this.client.getApiKey(),
    });
    return `${wsUrl}${query}`;
  }
}
