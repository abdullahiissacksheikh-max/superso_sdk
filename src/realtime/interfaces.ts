/**
 * Contracts for every Realtime submodule. Kept separate from types.ts
 * (data shapes) and protocol.ts (wire frame shapes) so realtime.ts can
 * compose the module without reaching into implementation details.
 */

import { ApiResponse } from '../types/index.js';
import { OutboundMessage } from './protocol.js';
import {
  DatabaseEventName,
  RealtimeChannelType,
  RealtimeConnectionState,
  RealtimePresence,
  RealtimePresenceListResult,
  RealtimePublishRequest,
  RealtimePublishResult,
} from './types.js';

/** Handler signature for a decoded outbound frame or a named SDK event. */
export type RealtimeEventHandler<T = unknown> = (payload: T) => void;

/**
 * The typed event emitter shared by every submodule (events.ts). Every
 * decoded frame and lifecycle notification is dispatched through exactly
 * one emitter instance — no submodule keeps its own listener map.
 */
export interface IRealtimeEventEmitter {
  on<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void;
  once<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void;
  off<T = unknown>(event: string, handler: RealtimeEventHandler<T>): void;
  emit<T = unknown>(event: string, payload: T): void;
}

/** §6 Connection lifecycle contract, implemented by connection.ts. */
export interface IRealtimeConnection {
  connect(): Promise<void>;
  disconnect(): void;
  reconnect(): Promise<void>;
  isConnected(): boolean;
  connectionState(): RealtimeConnectionState;
  waitUntilConnected(timeoutMs?: number): Promise<void>;
  send(frame: unknown): void;
  sendAndAwait<T extends OutboundMessage>(frame: Record<string, unknown>, timeoutMs?: number): Promise<T>;
}

/** §8 Channel system contract, implemented by channels.ts. */
export interface IChannelsModule {
  subscribe(channel: string): Promise<void>;
  unsubscribe(channel: string): Promise<void>;
  subscriptions(): string[];
  isSubscribed(channel: string): boolean;
  channelType(channel: string): RealtimeChannelType;
}

/** §9 Presence engine contract, implemented by presence.ts. */
export interface IPresenceModule {
  setPresence(channel: string, status: string, metadata?: Record<string, unknown>): Promise<void>;
  online(channel: string, metadata?: Record<string, unknown>): Promise<void>;
  away(channel: string, metadata?: Record<string, unknown>): Promise<void>;
  busy(channel: string, metadata?: Record<string, unknown>): Promise<void>;
  invisible(channel: string, metadata?: Record<string, unknown>): Promise<void>;
  getPresence(channel: string): Promise<ApiResponse<RealtimePresenceListResult>>;
}

/** §10 Broadcast engine contract, implemented by broadcast.ts. */
export interface IBroadcastModule {
  publish(channel: string, event: string, data?: unknown): Promise<void>;
  broadcast(channel: string, event: string, data?: unknown): Promise<void>;
  send(channel: string, event: string, data?: unknown): Promise<void>;
}

/** §13 REST API Reference — SDK, implemented by client.ts. */
export interface IRealtimeRestClient {
  publish(body: RealtimePublishRequest): Promise<ApiResponse<RealtimePublishResult>>;
  broadcast(body: RealtimePublishRequest): Promise<ApiResponse<RealtimePublishResult>>;
  presence(channel: string): Promise<ApiResponse<RealtimePresenceListResult>>;
}

/** A single presence entry as exposed to application code (alias for readability at call sites). */
export type PresenceEntry = RealtimePresence;

/** A documented database bridge event name, re-exported here for interface signatures. */
export type { DatabaseEventName };
