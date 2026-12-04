/**
 * Domain types for the Realtime module, mirrored from docs/realtime.md.
 * Names are prefixed with `Realtime` (matching the `AuthUser`/`DatabaseDocument`
 * convention used by the other modules) so they never collide with the
 * shared root types or a sibling module's exports once everything is
 * re-exported from the SDK root via `export *`.
 */

// ── §6 Connection lifecycle ──────────────────────────────────────────────

/** Local client-side connection lifecycle state (docs/realtime.md §6 lifecycle, client-observable). */
export enum RealtimeConnectionState {
  Idle = 'idle',
  Connecting = 'connecting',
  Open = 'open',
  Reconnecting = 'reconnecting',
  Closing = 'closing',
  Closed = 'closed',
}

/**
 * The `settings` object embedded in the `connected` frame (docs/realtime.md
 * §6, §18) — the server communicates its realtime configuration to the
 * client on every connect so the SDK can drive heartbeat/reconnect timing.
 */
export interface RealtimeSettings {
  heartbeat_interval_sec: number;
  reconnect_enabled: boolean;
  reconnect_interval_sec: number;
  reconnect_max_attempts: number;
  max_message_size_kb: number;
  offline_queue_enabled: boolean;
}

/** `data` payload of the `connected` frame (docs/realtime.md §12). */
export interface RealtimeClientInfo {
  client_id: string;
  project_id: string;
  authenticated: boolean;
  user_id?: string | null;
  settings: RealtimeSettings;
}

// ── §8 Channel system ─────────────────────────────────────────────────────

export type RealtimeChannelType = 'database' | 'presence' | 'broadcast' | 'custom';

/**
 * Infers a channel's type from its name, per the exact prefix rules in
 * docs/realtime.md §8: `database:` → database, `presence/` → presence,
 * `broadcast/` → broadcast, anything else → custom.
 */
export function inferChannelType(channel: string): RealtimeChannelType {
  if (channel.startsWith('database:')) return 'database';
  if (channel.startsWith('presence/')) return 'presence';
  if (channel.startsWith('broadcast/')) return 'broadcast';
  return 'custom';
}

// ── §9 Presence engine ────────────────────────────────────────────────────

export type PresenceStatus = 'online' | 'away' | 'busy' | 'invisible';

/** A single presence entry, as returned by `getPresence()` and carried in `presence.join` events. */
export interface RealtimePresence {
  user_id: string;
  channel?: string;
  status: PresenceStatus;
  metadata?: Record<string, unknown>;
  updated_at?: string;
}

/** `data` payload of `GET /v1/realtime/presence/:channel` (docs/realtime.md §13, §14). */
export interface RealtimePresenceListResult {
  channel: string;
  presence: RealtimePresence[];
  total: number;
}

// ── §10 Broadcast engine ──────────────────────────────────────────────────

/** `data` payload of `POST /v1/realtime/publish` and `/broadcast` (docs/realtime.md §13). */
export interface RealtimePublishRequest {
  channel: string;
  event: string;
  data?: unknown;
}

export interface RealtimePublishResult {
  channel: string;
  event: string;
}

// ── §11 Database integration ──────────────────────────────────────────────

/** Every documented database bridge event name (docs/realtime.md §11, §15). */
export type DatabaseEventName =
  | 'database.document.created'
  | 'database.document.updated'
  | 'database.document.patched'
  | 'database.document.deleted'
  | 'database.document.restored'
  | 'database.collection.created'
  | 'database.collection.deleted';

/** `data` payload of a `database.document.*` event (docs/realtime.md §11, §15). */
export interface DatabaseEventPayload<T = Record<string, unknown>> {
  doc_id: string;
  collection: string;
  data: T;
  version: number;
  created_at?: string;
  updated_at?: string;
}

/**
 * `data` payload of a `database.collection.*` event. Distinct shape from
 * `DatabaseEventPayload` — there is no single document involved, so this
 * describes the collection itself rather than a document. `name`,
 * `parent_path`, and `document_count` are only present on
 * `database.collection.created` (the collection is already gone by the
 * time `database.collection.deleted` fires, so only `path` is known).
 */
export interface DatabaseCollectionEventPayload {
  path: string;
  name?: string;
  parent_path?: string | null;
  document_count?: number;
}

// ── §15 Full event catalogue ──────────────────────────────────────────────

/** Every documented event name from the Full Event Catalogue (docs/realtime.md §15). */
export type RealtimeCatalogueEvent =
  | 'connection.open'
  | 'connection.closed'
  | 'connection.timeout'
  | 'connection.reconnect'
  | 'channel.subscribed'
  | 'channel.unsubscribed'
  | 'presence.join'
  | 'presence.leave'
  | 'presence.sync'
  | 'broadcast.sent'
  | 'broadcast.received'
  | DatabaseEventName
  | 'authentication.success'
  | 'authentication.failed'
  | 'heartbeat.ping'
  | 'heartbeat.pong'
  | 'system.shutdown';
