import { HttpClient } from '../client/index.js';
import { SignalingRole, TrackLabelSource } from './enums.js';
import { MediaConnectOptions, MediaConnection, MediaConnectionEventMap, MediaConnectionTuning } from './connection.js';
import { MediaUnsubscribe } from './events.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { IceCandidatePayload, MediaConnectionInfo, MediaConstraints } from './types.js';

/**
 * Thin factory around the platform's native `WebSocket` constructor, scoped
 * to the Media signaling socket (`GET /v1/media/signal`). Mirrors
 * `realtime/websocket.ts`'s convention exactly: this is the ONLY place a
 * `WebSocket` is instantiated for signaling — connection.ts always goes
 * through `createMediaSocket()`, never `new WebSocket()` directly.
 *
 * Assumes a global `WebSocket` (browsers, Deno, Bun, Node 22+) — no
 * WebSocket client library is bundled as a dependency.
 */

/** Minimal surface of the WHATWG WebSocket API this module relies on. */
export interface MediaSocketLike {
  readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

/** Mirrors the standard `WebSocket.readyState` values without depending on the DOM lib enum. */
export const MEDIA_SOCKET_READY_STATE = {
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
} as const;

/** Creates a new WebSocket connection to `url`. */
export function createMediaSocket(url: string): MediaSocketLike {
  const globalWebSocket = (globalThis as { WebSocket?: new (url: string) => MediaSocketLike }).WebSocket;
  if (!globalWebSocket) {
    throw new Error(
      'Media: no global `WebSocket` implementation was found in this runtime. ' +
        'Superso Media signaling requires a WHATWG-compatible WebSocket (available natively in browsers and Node 22+).'
    );
  }
  return new globalWebSocket(url);
}

/**
 * WebSocketModule — the public signaling surface (`media.websocket`,
 * `media.publishers`, `media.subscribers`). A thin, typed wrapper around
 * `MediaConnection` (connection.ts): no raw socket, URL or frame reaches the
 * caller. The participant token stored by `sessions.join()` is sent
 * automatically, and the contract's reconnect rules are applied (never after
 * kick/ban/session end/leave; breakout moves re-route; drops back off).
 */
export class WebSocketModule {
  private readonly connection: MediaConnection;

  constructor(client: HttpClient, tokens?: ParticipantTokenStore, tuning?: MediaConnectionTuning) {
    this.connection = new MediaConnection(client, tokens, tuning);
  }

  /** Opens `GET /v1/media/signal` for `sessionId` (role string or full options). */
  connect(sessionId: string, roleOrOptions: SignalingRole | MediaConnectOptions): Promise<void> {
    return this.connection.connect(sessionId, roleOrOptions);
  }

  /** Closes the signaling connection. No automatic reconnect follows an explicit disconnect. */
  disconnect(): void {
    this.connection.disconnect();
  }

  /** Reopens the socket so the caller can renegotiate its `RTCPeerConnection` with `iceRestart: true`. */
  restartIce(): Promise<void> {
    return this.connection.restartIce();
  }

  isConnected(): boolean {
    return this.connection.isConnected();
  }

  /** Snapshot: state, session, role, participant, breakout room, reconnect attempts, last disconnect code. */
  info(): MediaConnectionInfo {
    return this.connection.info();
  }

  /** Capture/encoding hints from the last `ready` frame (apply to getUserMedia / RTCRtpSender; never simulcast). */
  mediaConstraints(): MediaConstraints | undefined {
    return this.connection.mediaConstraints();
  }

  sendOffer(sdp: string): void {
    this.connection.sendOffer(sdp);
  }

  sendAnswer(sdp: string): void {
    this.connection.sendAnswer(sdp);
  }

  sendIceCandidate(candidate: IceCandidatePayload): void {
    this.connection.sendIceCandidate(candidate);
  }

  /** Labels a published track (`track_info {track_id, source}`) — send BEFORE the offer that adds it; see `MediaConnection.sendTrackInfo`. */
  sendTrackInfo(trackId: string, source: TrackLabelSource): void {
    this.connection.sendTrackInfo(trackId, source);
  }

  onOpen(handler: () => void): MediaUnsubscribe {
    return this.connection.on('open', () => handler());
  }

  /** `ready` — ICE servers, participant id/token, breakout room and media constraints (fires on every (re)connect). */
  onReady(handler: (payload: MediaConnectionEventMap['ready']) => void): MediaUnsubscribe {
    return this.connection.on('ready', handler);
  }

  onClose(handler: (info: MediaConnectionEventMap['close']) => void): MediaUnsubscribe {
    return this.connection.on('close', handler);
  }

  onError(handler: (error: MediaConnectionEventMap['error']) => void): MediaUnsubscribe {
    return this.connection.on('error', handler);
  }

  /** Server `disconnect {code, reason}` frame (MEDIA_KICKED, MEDIA_BREAKOUT_MOVED, …). */
  onDisconnect(handler: (payload: MediaConnectionEventMap['disconnect']) => void): MediaUnsubscribe {
    return this.connection.on('disconnect', handler);
  }

  /** The server closed the connection for good (no reconnect will follow). */
  onTerminated(handler: (payload: MediaConnectionEventMap['terminated']) => void): MediaUnsubscribe {
    return this.connection.on('terminated', handler);
  }

  onReconnecting(handler: (info: MediaConnectionEventMap['reconnecting']) => void): MediaUnsubscribe {
    return this.connection.on('reconnecting', handler);
  }

  onReconnected(handler: () => void): MediaUnsubscribe {
    return this.connection.on('reconnected', () => handler());
  }

  onReconnectFailed(handler: (info: MediaConnectionEventMap['reconnect_failed']) => void): MediaUnsubscribe {
    return this.connection.on('reconnect_failed', handler);
  }

  onAuthMissing(handler: (info: MediaConnectionEventMap['auth_missing']) => void): MediaUnsubscribe {
    return this.connection.on('auth_missing', handler);
  }

  onOffer(handler: (payload: MediaConnectionEventMap['offer']) => void): MediaUnsubscribe {
    return this.connection.on('offer', handler);
  }

  onAnswer(handler: (payload: MediaConnectionEventMap['answer']) => void): MediaUnsubscribe {
    return this.connection.on('answer', handler);
  }

  onIceCandidate(handler: (payload: MediaConnectionEventMap['ice_candidate']) => void): MediaUnsubscribe {
    return this.connection.on('ice_candidate', handler);
  }
}
