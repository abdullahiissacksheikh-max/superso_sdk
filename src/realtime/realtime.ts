import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { SdkModule } from '../interfaces/index.js';
import { BroadcastModule } from './broadcast.js';
import { createDatabaseChannels, ChannelsModule, DatabaseChannels } from './channels.js';
import { RealtimeConnection } from './connection.js';
import { RealtimeEventEmitter } from './events.js';
import { RealtimeEventHandler } from './interfaces.js';
import { PresenceModule } from './presence.js';
import { RealtimeRestClient } from './client.js';
import { PresenceStatus, RealtimeChannelType, RealtimeConnectionState, RealtimePresenceListResult } from './types.js';

/**
 * RealtimeModule is the composition root for docs/realtime.md. It exposes
 * a single flat API — mirroring the reference SDK shape in docs/realtime.md
 * §19 — so applications never construct a WebSocket, a `ws://`/`wss://`
 * URL, or a raw JSON protocol frame themselves:
 *
 *   await realtime.connect();
 *   await realtime.subscribe("database:users");
 *   realtime.on("event", (frame) => { ... });
 *   await realtime.publish("broadcast/chat", "message.sent", { text });
 *   await realtime.setPresence("presence/lobby", "online", { name });
 *
 * Every submodule (connection, channels, presence, broadcast, REST client)
 * receives only the shared `HttpClient` (or, for the ones that need it,
 * the connection built from it) — authentication (API key + access token)
 * and the base URL are reused automatically; no submodule builds its own
 * headers or URLs.
 */
export class RealtimeModule implements SdkModule {
  private readonly emitter: RealtimeEventEmitter;
  private readonly connection: RealtimeConnection;
  private readonly channelsModule: ChannelsModule;
  private readonly presenceModule: PresenceModule;
  private readonly broadcastModule: BroadcastModule;

  /** REST-only variants of publish/broadcast/presence (docs/realtime.md §13) — for callers that cannot hold a persistent connection. */
  readonly rest: RealtimeRestClient;
  /** `realtime.database.collection(name)` / `.document(collection, docId)` (docs/realtime.md §11). */
  readonly database: DatabaseChannels;

  constructor(readonly client: HttpClient) {
    this.emitter = new RealtimeEventEmitter();
    this.connection = new RealtimeConnection(client, this.emitter);
    this.channelsModule = new ChannelsModule(this.connection);
    this.rest = new RealtimeRestClient(client);
    this.presenceModule = new PresenceModule(this.connection, this.rest);
    this.broadcastModule = new BroadcastModule(this.connection);
    this.database = createDatabaseChannels(this.channelsModule, this.emitter);
  }

  // ── §6 Connection lifecycle ─────────────────────────────────────────
  connect(): Promise<void> {
    return this.connection.connect();
  }

  disconnect(): void {
    this.channelsModule.reset();
    this.connection.disconnect();
  }

  reconnect(): Promise<void> {
    this.channelsModule.reset();
    return this.connection.reconnect();
  }

  isConnected(): boolean {
    return this.connection.isConnected();
  }

  connectionState(): RealtimeConnectionState {
    return this.connection.connectionState();
  }

  waitUntilConnected(timeoutMs?: number): Promise<void> {
    return this.connection.waitUntilConnected(timeoutMs);
  }

  /** Sends an application-level `ping` and resolves once the matching `pong` arrives. */
  ping(timeoutMs?: number): Promise<void> {
    return this.connection.sendAndAwait({ type: 'ping' }, timeoutMs).then(() => undefined);
  }

  // ── §8 Channel system ────────────────────────────────────────────────
  subscribe(channel: string): Promise<void> {
    return this.channelsModule.subscribe(channel);
  }

  unsubscribe(channel: string): Promise<void> {
    return this.channelsModule.unsubscribe(channel);
  }

  subscriptions(): string[] {
    return this.channelsModule.subscriptions();
  }

  isSubscribed(channel: string): boolean {
    return this.channelsModule.isSubscribed(channel);
  }

  channelType(channel: string): RealtimeChannelType {
    return this.channelsModule.channelType(channel);
  }

  // ── §10 Broadcast engine — publish/broadcast/send are aliases of one implementation ──
  publish(channel: string, event: string, data?: unknown): Promise<void> {
    return this.broadcastModule.publish(channel, event, data);
  }

  broadcast(channel: string, event: string, data?: unknown): Promise<void> {
    return this.broadcastModule.broadcast(channel, event, data);
  }

  send(channel: string, event: string, data?: unknown): Promise<void> {
    return this.broadcastModule.send(channel, event, data);
  }

  // ── §9 Presence engine ───────────────────────────────────────────────
  setPresence(channel: string, status: PresenceStatus, metadata?: Record<string, unknown>): Promise<void> {
    return this.presenceModule.setPresence(channel, status, metadata);
  }

  online(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.presenceModule.online(channel, metadata);
  }

  away(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.presenceModule.away(channel, metadata);
  }

  busy(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.presenceModule.busy(channel, metadata);
  }

  invisible(channel: string, metadata?: Record<string, unknown>): Promise<void> {
    return this.presenceModule.invisible(channel, metadata);
  }

  /** `GET /v1/realtime/presence/:channel` (no WebSocket equivalent is documented). */
  getPresence(channel: string): Promise<ApiResponse<RealtimePresenceListResult>> {
    return this.presenceModule.getPresence(channel);
  }

  // ── Event system (docs/realtime.md EVENT SYSTEM) ────────────────────
  on<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void {
    this.emitter.on(event, handler);
  }

  once<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void {
    this.emitter.once(event, handler);
  }

  off<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void {
    this.emitter.off(event, handler);
  }
}
