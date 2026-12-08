/**
 * Response DTOs for the Notification module — the `data` payload shape of
 * every endpoint's success envelope, mirrored field-for-field from
 * docs/notification.md. The outer `{success, message, data}` envelope itself
 * is the shared `ApiResponse<T>` (see ../types) — these types describe only
 * the `T`.
 */

import {
  EventTemplateMapping,
  NotificationChannel,
  NotificationEvent,
  NotificationProviderName,
  QueueItem,
} from './types.js';

// ── Send ──────────────────────────────────────────────────────────────────

/** `data` payload of `POST /send` (docs/notification.md "Send a Notification" — Response). */
export interface NotificationSendResult {
  log_id: string;
  queue_id: string;
  status: string;
  provider: NotificationProviderName;
  provider_response?: string;
  execution_time_ms: number;
}

// ── Broadcast ─────────────────────────────────────────────────────────────

/** `data` payload of `POST /broadcast` (docs/notification.md "Broadcast" — Response). */
export interface BroadcastResult {
  batch_id: string;
  status: string;
  total_count: number;
  sent_count: number;
}

// ── Trigger ───────────────────────────────────────────────────────────────

/** One entry of `data.deliveries[]` on a successful (non dry-run) trigger. */
export interface TriggerDelivery {
  channel: NotificationChannel;
  template_slug: string;
  log_id: string;
  status: string;
  provider: NotificationProviderName;
}

/** One entry of `data.deliveries[]` on a `dry_run` trigger. */
export interface TriggerDryRunDelivery {
  channel: NotificationChannel;
  template_slug: string;
  rendered_subject?: string;
  rendered_body?: string;
  status: string;
  warnings?: string[];
}

/**
 * One entry of `data.channels_skipped[]`. Previously typed here as a bare
 * `NotificationChannel[]` — the backend has always returned an object per
 * skipped channel (`{channel, reason}`), never a plain channel-name string.
 * Fixed for v0.3.1.
 */
export interface SkippedChannel {
  channel: NotificationChannel;
  reason: string;
}

/** `data` payload of `POST /trigger` (docs/notification.md "Trigger Event" — Response, both variants). */
export interface TriggerResult {
  event_id: string;
  event_key: string;
  recipient_id?: string;
  /**
   * Was `dry_run` here previously — the backend field is actually named
   * `is_dry_run` (verified against the Go response DTO), so the old name
   * never matched a real response and always deserialized to `undefined`.
   * Fixed for v0.3.1.
   */
  is_dry_run?: boolean;
  channels_triggered?: NotificationChannel[];
  channels_skipped?: SkippedChannel[];
  deliveries: (TriggerDelivery | TriggerDryRunDelivery)[];
  execution_time_ms?: number;
}

// ── Events ────────────────────────────────────────────────────────────────

/**
 * `data` payload of `GET /events/:id/history` (docs/notification.md "Event
 * History"). `items` are `QueueItem`s — the exact same records `POST
 * /trigger` writes and `queue.list()`/`queue.history()` read — not a
 * separate, potentially-drifting history record type.
 */
export interface EventHistoryResult {
  event: NotificationEvent;
  items: QueueItem[];
  total: number;
  limit: number;
  offset: number;
}

/** `data` payload of `GET /events/:id/templates` — the event's current channel → template mappings. */
export interface EventTemplatesResult {
  items: EventTemplateMapping[];
  total: number;
}

// ── Inbox ─────────────────────────────────────────────────────────────────

/** `data` payload of `GET /inbox/count` (docs/notification.md "Inbox Counts"). */
export interface InboxCountResult {
  total: number;
  unread: number;
}

/** `data` payload of `DELETE`/`PATCH` inbox mutation endpoints that only confirm success. */
export interface InboxActionResult {
  success: boolean;
  message?: string;
}

// ── Devices ───────────────────────────────────────────────────────────────

/** `data` payload returned when a queue item, device, or similar resource is cancelled/unregistered. */
export interface NotificationActionResult {
  success: boolean;
  message?: string;
}

// ── Preferences ───────────────────────────────────────────────────────────

/** `data` payload of `POST /preferences/reset` (docs/notification.md "Reset Preferences" — returns platform defaults). */
export type PreferenceResetResult = Record<string, unknown>;

/**
 * `data` payload of `POST /preferences/preview` (backend
 * `PreviewPreferencesResponse`) — what the preference gate would do for
 * this user/channel/category, without sending anything.
 */
export interface PreferencePreviewResult {
  will_receive: boolean;
  /** Skip reason when `will_receive` is false. */
  blocked_by?: string;
  /** Per-channel enabled state. */
  channels: Record<string, boolean>;
  /** Human-readable explanations. */
  notes: string[];
}
