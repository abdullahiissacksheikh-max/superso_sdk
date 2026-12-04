import { PresenceStatus } from './types.js';

/**
 * Wire protocol frame shapes and (de)serialization, mirrored exactly from
 * docs/realtime.md §12 (WebSocket Protocol). This is the ONLY place JSON
 * frames are encoded or decoded — every other file sends/receives typed
 * frame objects through connection.ts, never raw strings.
 */

// ── Inbound (client → server) ────────────────────────────────────────────

export interface PingMessage {
  type: 'ping';
  id?: string;
}

export interface SubscribeMessage {
  type: 'subscribe';
  channel: string;
  id?: string;
}

export interface UnsubscribeMessage {
  type: 'unsubscribe';
  channel: string;
  id?: string;
}

export interface PublishMessage {
  type: 'publish';
  channel: string;
  event: string;
  data?: unknown;
  id?: string;
}

export interface PresenceMessage {
  type: 'presence';
  channel: string;
  status: PresenceStatus;
  data?: unknown;
  id?: string;
}

export type InboundMessage = PingMessage | SubscribeMessage | UnsubscribeMessage | PublishMessage | PresenceMessage;

// ── Outbound (server → client) ───────────────────────────────────────────

export interface ConnectedFrame {
  type: 'connected';
  data: unknown;
  timestamp: number;
}

export interface SubscribedFrame {
  type: 'subscribed';
  channel: string;
  id?: string;
  timestamp: number;
}

export interface UnsubscribedFrame {
  type: 'unsubscribed';
  channel: string;
  id?: string;
  timestamp: number;
}

export interface PublishedFrame {
  type: 'published';
  channel: string;
  event: string;
  id?: string;
  timestamp: number;
}

export interface PresenceSetFrame {
  type: 'presence_set';
  channel: string;
  id?: string;
  timestamp: number;
}

/** A `presence.join` / `presence.leave` (or other presence event) push. */
export interface PresenceFrame {
  type: 'presence';
  event: string;
  channel: string;
  data: unknown;
  timestamp: number;
}

/** Generic event delivery — database bridge events and custom broadcasts alike. */
export interface EventFrame {
  type: 'event';
  channel: string;
  event: string;
  data: unknown;
  timestamp: number;
}

export interface PongFrame {
  type: 'pong';
  id?: string;
  timestamp: number;
}

export interface ErrorFrame {
  type: 'error';
  code: string;
  message: string;
  id?: string;
  timestamp: number;
}

export type OutboundMessage =
  | ConnectedFrame
  | SubscribedFrame
  | UnsubscribedFrame
  | PublishedFrame
  | PresenceSetFrame
  | PresenceFrame
  | EventFrame
  | PongFrame
  | ErrorFrame;

/** Frame types that carry a client-generated `id` echoed back for correlation. */
export type CorrelatedFrame = SubscribedFrame | UnsubscribedFrame | PublishedFrame | PresenceSetFrame | ErrorFrame;

/** Serializes an inbound message for transmission. The only place `JSON.stringify` is called on a frame. */
export function encodeMessage(message: InboundMessage): string {
  return JSON.stringify(message);
}

/**
 * Parses a raw WebSocket text frame into a typed `OutboundMessage`. The
 * only place `JSON.parse` is called on incoming frame data. Throws a plain
 * `Error` on malformed input — callers (connection.ts) translate this into
 * a `ProtocolError`.
 */
export function decodeMessage(raw: string): OutboundMessage {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Realtime: received a non-JSON frame: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!parsed || typeof parsed !== 'object' || typeof (parsed as { type?: unknown }).type !== 'string') {
    throw new Error('Realtime: received a frame with no string "type" field.');
  }
  return parsed as OutboundMessage;
}
