import { HttpClient } from '../client/index.js';
import { buildQueryString } from '../utils/index.js';
import { ConnectionError, ProtocolError, mapRealtimeErrorFrame } from './errors.js';
import { HeartbeatManager } from './heartbeat.js';
import { IRealtimeConnection, IRealtimeEventEmitter } from './interfaces.js';
import { generateRequestId, MessageCorrelator, RAW_FRAME_EVENT } from './messages.js';
import { decodeMessage, encodeMessage, InboundMessage, OutboundMessage } from './protocol.js';
import { ReconnectManager } from './reconnect.js';
import { RealtimeConnectionState, RealtimeSettings } from './types.js';
import { createWebSocket, WEBSOCKET_READY_STATE, WebSocketLike } from './websocket.js';

const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_CONNECT_TIMEOUT_MS = 15_000;

/**
 * Owns the single WebSocket for this SDK instance (docs/realtime.md §6
 * Connection Lifecycle). Builds the handshake URL entirely from the
 * shared `HttpClient` (base URL, API key, access token) — the application
 * never constructs or touches a `ws://`/`wss://` URL itself. Wires
 * heartbeat.ts and reconnect.ts together and feeds every decoded frame
 * into the shared event emitter (events.ts).
 */
export class RealtimeConnection implements IRealtimeConnection {
  private socket: WebSocketLike | null = null;
  private state: RealtimeConnectionState = RealtimeConnectionState.Idle;
  private connectPromise: Promise<void> | null = null;
  private explicitDisconnect = false;

  private readonly correlator: MessageCorrelator;
  private readonly heartbeat: HeartbeatManager;
  private readonly reconnectManager: ReconnectManager;

  constructor(
    private readonly client: HttpClient,
    private readonly emitter: IRealtimeEventEmitter
  ) {
    this.correlator = new MessageCorrelator(emitter);
    this.heartbeat = new HeartbeatManager(this);
    this.reconnectManager = new ReconnectManager(emitter, () => this.connect());
  }

  connectionState(): RealtimeConnectionState {
    return this.state;
  }

  isConnected(): boolean {
    return this.state === RealtimeConnectionState.Open;
  }

  /** Opens the WebSocket and resolves once the `connected` frame has been received. */
  connect(): Promise<void> {
    if (this.connectPromise && (this.state === RealtimeConnectionState.Connecting || this.state === RealtimeConnectionState.Open)) {
      return this.connectPromise;
    }

    this.explicitDisconnect = false;
    this.state = RealtimeConnectionState.Connecting;

    this.connectPromise = new Promise<void>((resolve, reject) => {
      let settled = false;
      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        fn();
      };

      let socket: WebSocketLike;
      try {
        socket = createWebSocket(this.buildUrl());
      } catch (err) {
        this.state = RealtimeConnectionState.Closed;
        reject(err instanceof Error ? new ConnectionError(err.message) : new ConnectionError());
        return;
      }
      this.socket = socket;

      const connectTimer = setTimeout(() => {
        settle(() => {
          socket.close();
          this.state = RealtimeConnectionState.Closed;
          reject(new ConnectionError('Realtime: timed out waiting for the "connected" frame.'));
        });
      }, DEFAULT_CONNECT_TIMEOUT_MS);

      socket.onmessage = (event) => this.handleFrame(String(event.data), () => settle(resolve));

      socket.onerror = () => {
        settle(() => reject(new ConnectionError('Realtime: the WebSocket connection failed.')));
      };

      socket.onclose = () => this.handleClose(() => settle(() => reject(new ConnectionError('Realtime: connection closed before the "connected" frame arrived.'))));
    });

    return this.connectPromise;
  }

  /** Closes the connection. No automatic reconnect follows an explicit disconnect(). */
  disconnect(): void {
    this.explicitDisconnect = true;
    this.reconnectManager.cancel();
    this.heartbeat.stop();
    this.state = RealtimeConnectionState.Closing;
    this.socket?.close(1000, 'client disconnect');
    this.socket = null;
    this.connectPromise = null;
  }

  /** Forces a fresh connection (closes the current socket, if any, then reconnects). */
  reconnect(): Promise<void> {
    this.disconnect();
    return this.connect();
  }

  waitUntilConnected(timeoutMs: number = DEFAULT_CONNECT_TIMEOUT_MS): Promise<void> {
    if (this.isConnected()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.emitter.off('connected', onConnected);
        reject(new ConnectionError('Realtime: timed out waiting for the connection to open.'));
      }, timeoutMs);
      const onConnected = () => {
        clearTimeout(timer);
        resolve();
      };
      this.emitter.once('connected', onConnected);
    });
  }

  /** Sends a single frame with no response correlation. */
  send(frame: InboundMessage): void {
    if (!this.socket || this.socket.readyState !== WEBSOCKET_READY_STATE.OPEN) {
      throw new ConnectionError('Realtime: cannot send a message while the connection is not open.');
    }
    this.socket.send(encodeMessage(frame));
  }

  /** Sends a frame and resolves with the server's correlated acknowledgement (or rejects on `error`/timeout). */
  sendAndAwait<T extends OutboundMessage>(frame: Record<string, unknown>, timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS): Promise<T> {
    const id = (frame.id as string | undefined) ?? generateRequestId();
    const withId = { ...frame, id } as InboundMessage;
    const pending = this.correlator.register<T>(id, timeoutMs);
    this.send(withId);
    return pending;
  }

  private handleFrame(raw: string, onConnectedFrame: () => void): void {
    let frame: OutboundMessage;
    try {
      frame = decodeMessage(raw);
    } catch (err) {
      this.emitter.emit('error', new ProtocolError(err instanceof Error ? err.message : 'Malformed realtime frame received.'));
      return;
    }

    // Every frame — including ack-only ones (published, presence_set, pong) — goes to the correlator.
    this.emitter.emit(RAW_FRAME_EVENT, frame);

    switch (frame.type) {
      case 'connected': {
        const settings = (frame.data as { settings?: RealtimeSettings } | undefined)?.settings;
        this.state = RealtimeConnectionState.Open;
        this.reconnectManager.reset();
        if (settings) {
          this.heartbeat.start(settings.heartbeat_interval_sec);
          this.reconnectManager.updatePolicy({
            enabled: settings.reconnect_enabled,
            intervalSec: settings.reconnect_interval_sec,
            maxAttempts: settings.reconnect_max_attempts,
          });
        }
        this.emitter.emit('connected', frame.data);
        onConnectedFrame();
        break;
      }
      case 'error':
        this.emitter.emit('error', mapRealtimeErrorFrame(frame));
        break;
      case 'subscribed':
        this.emitter.emit('subscribed', frame);
        break;
      case 'unsubscribed':
        this.emitter.emit('unsubscribed', frame);
        break;
      case 'event':
        this.emitter.emit('event', frame);
        break;
      case 'presence':
        this.emitter.emit('presence', frame);
        break;
      // 'published', 'presence_set', and 'pong' are acknowledgement-only
      // frames — delivered to callers exclusively via the RAW_FRAME_EVENT
      // correlator dispatch above, not as a public named event.
    }
  }

  private handleClose(onCloseBeforeConnected: () => void): void {
    this.heartbeat.stop();
    const wasOpen = this.state === RealtimeConnectionState.Open;
    this.state = RealtimeConnectionState.Closed;
    this.correlator.rejectAll(new ConnectionError('Realtime: connection closed before a response arrived.'));
    onCloseBeforeConnected();
    this.emitter.emit('disconnected', undefined);

    if (wasOpen && !this.explicitDisconnect) {
      this.state = RealtimeConnectionState.Reconnecting;
      this.reconnectManager.scheduleReconnect();
    }
  }

  /** Builds the `ws://`/`wss://` handshake URL from the shared HttpClient's base URL, API key, and access token. */
  private buildUrl(): string {
    const httpUrl = this.client.resolveUrl('/realtime');
    const wsUrl = httpUrl.replace(/^http/, 'ws');
    const query = buildQueryString({
      api_key: this.client.getApiKey(),
      token: this.client.getAccessToken(),
    });
    return `${wsUrl}${query}`;
  }
}
