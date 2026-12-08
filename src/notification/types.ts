/**
 * Domain types for the Notification module, mirrored exactly from
 * docs/notification.md. Names follow the `AuthUser`/`DatabaseDocument`
 * convention used by every other module: prefix with `Notification` where a
 * bare noun would collide with a global or another module's export.
 *
 * `Notification` itself is intentionally NOT declared as a bare type name —
 * `tsconfig.json` includes the `DOM` lib, which ambiently declares a global
 * `Notification` interface (the browser desktop-notification API). Reusing
 * that name here would shadow the global exactly like the `Document` name
 * did for the Database module (see database/types.ts) — so every concrete
 * resource type below is prefixed instead (`NotificationLog`, `Template`,
 * `Schedule`, `Device`, `Provider`, and `Analytics` are safe as-is: none of
 * them collide with a DOM/ES global or a sibling module's export).
 */

// ── Shared enums ─────────────────────────────────────────────────────────

/** Delivery channel — every Send/Broadcast/Trigger/Template/Schedule/Queue endpoint accepts these four. */
export type NotificationChannel = 'inapp' | 'push' | 'email' | 'sms';

/** In-app inbox item priority (docs/notification.md "In-App Inbox" — Inbox item fields). */
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

/** What created a queue item / log entry (docs/notification.md "Queue Sources"). */
export type NotificationSource = 'manual' | 'event' | 'schedule' | 'broadcast' | 'sdk' | 'api' | 'system';

/** Queue item lifecycle status (docs/notification.md "Queue Statuses"). */
export type QueueStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

/** Delivery provider behind a channel (docs/notification.md "Queue Item Fields" / "Providers"). */
export type NotificationProviderName = 'fcm' | 'apns' | 'resend' | 'africastalking' | 'hormuud' | 'inapp';

/** `POST /broadcast` recipient resolution mode (docs/notification.md "Broadcast Targets"). */
export type BroadcastTargetMode = 'device_users' | 'auth_users' | 'selected_users';

/** `POST /schedules` recipient resolution mode (docs/notification.md "Create Schedule" — Recipient Types). */
export type ScheduleRecipientType = 'user' | 'device_users' | 'auth_users';

/** Schedule cadence (docs/notification.md "Create Schedule"). */
export type ScheduleType = 'once' | 'recurring';

/** Schedule lifecycle status (docs/notification.md "Schedule Context Reference"). */
export type ScheduleStatus = 'active' | 'paused' | 'completed' | 'cancelled';

/** Preference digest cadence (docs/notification.md "Preferences" / "Notification Preferences (Enterprise)"). */
export type DeliveryFrequency = 'immediately' | 'hourly_digest' | 'daily_digest' | 'weekly_digest';

/** Preference notification sound mode (docs/notification.md "Update Preferences"). */
export type SoundSetting = 'default' | 'silent' | 'custom';

/** Registered push device platform (docs/notification.md "Devices" — Register Device). */
export type DevicePlatform = 'android' | 'ios' | 'web';

/** Registered push device provider (docs/notification.md "Devices" — Register Device). */
export type DeviceProviderName = 'fcm' | 'apns';

/** Sort order accepted by inbox list endpoints (docs/notification.md "List Inbox — All Items"). */
export type InboxSort = 'created_at_desc' | 'created_at_asc' | 'priority_desc' | 'priority_asc';

/** Sort column accepted by queue list endpoints (docs/notification.md "Queue — Filters and Pagination"). */
export type QueueSortBy = 'created_at' | 'started_at' | 'completed_at' | 'status' | 'attempts' | 'channel';

/** Sort direction accepted by queue list endpoints. */
export type SortDirection = 'asc' | 'desc';

/**
 * Generic offset-paginated list envelope shared by every Notification list
 * endpoint (`{items, total, limit, offset}` — docs/notification.md uses this
 * exact shape for Inbox, Preferences, Queue, Templates, Schedules, Devices).
 */
export interface NotificationPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

// ── In-App Inbox ─────────────────────────────────────────────────────────

/**
 * A single in-app inbox item. docs/notification.md documents two overlapping
 * field sets for the same resource — one example response uses `click_count`
 * with no `clicked`/`clicked_at`, another (and the dedicated "Inbox Item
 * Schema" reference table) uses `clicked`/`clicked_at` plus `starred_at` and
 * `icon` instead of `icon_url`. Both are kept here as optional so no
 * documented field is dropped and no undocumented field is invented.
 */
export interface InboxItem {
  id: string;
  project_id: string;
  user_id: string;
  log_id?: string | null;
  batch_id?: string | null;
  source?: NotificationSource;
  title: string;
  body: string;
  category?: string | null;
  priority: NotificationPriority;
  action_url?: string | null;
  icon?: string | null;
  icon_url?: string | null;
  image_url?: string | null;
  metadata?: Record<string, unknown> | null;
  is_read: boolean;
  is_archived: boolean;
  is_starred: boolean;
  is_deleted?: boolean;
  click_count?: number;
  clicked?: boolean;
  clicked_at?: string | null;
  read_at?: string | null;
  archived_at?: string | null;
  starred_at?: string | null;
  deleted_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** `data` payload of every `GET /inbox*` list endpoint (docs/notification.md "List Inbox — All Items"). */
export interface InboxList extends NotificationPage<InboxItem> {
  unread_count: number;
}

// ── Templates ─────────────────────────────────────────────────────────────

/**
 * Variable definition metadata for a template (docs/notification.md
 * "Variable Definitions"). Purely documentation/tooling metadata — never
 * read by the placeholder engine at send time.
 */
export interface TemplateVariable {
  key: string;
  description?: string;
  required?: boolean;
  default?: string;
}

/** A saved notification template (docs/notification.md "Templates — API"). */
export interface Template {
  id: string;
  name: string;
  slug: string;
  channel: NotificationChannel;
  subject?: string | null;
  body: string;
  variables?: TemplateVariable[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ── Events ────────────────────────────────────────────────────────────────

/**
 * One channel→template assignment on a NotificationEvent
 * (docs/notification.md "Event Object" / "Template Mapping Rules").
 */
export interface EventTemplateMapping {
  channel: NotificationChannel;
  template_slug: string;
  template_id?: string;
  template_name?: string;
  is_template_active: boolean;
}

/**
 * A notification event (docs/notification.md "Event Object"). Events are
 * orchestration objects — they map an `event_key` to zero or more channel
 * templates; `POST /trigger` resolves the mapping and delivers.
 *
 * Template mapping is optional: an event can be created with `templates: []`
 * (Workflow A — map channels later via `events.mapTemplates()`) or fully
 * mapped up front (Workflow B). An event with zero mappings is valid and
 * storable, it just can't be triggered yet — `trigger()` rejects it with a
 * `TriggerError` carrying HTTP 422 / `event_no_templates` until at least one
 * channel is mapped.
 */
export interface NotificationEvent {
  id: string;
  project_id: string;
  name: string;
  event_key: string;
  description?: string;
  category?: string;
  is_active: boolean;
  /** Alias of is_active — both are always present and always equal. */
  active: boolean;
  /** Derived server-side from templates[].channel — never compute this yourself. */
  mapped_channels: NotificationChannel[];
  templates: EventTemplateMapping[];
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// ── Schedules ─────────────────────────────────────────────────────────────

/** A saved recurring or one-time schedule (docs/notification.md "Schedules"). */
export interface Schedule {
  id: string;
  name: string;
  channel: NotificationChannel;
  template_id?: string | null;
  recipient_type: ScheduleRecipientType;
  recipient_ref?: string | null;
  schedule_type: ScheduleType;
  cron_expression?: string | null;
  run_at?: string | null;
  timezone?: string;
  max_runs?: number | null;
  status: ScheduleStatus;
  run_count: number;
  next_run_at?: string | null;
  last_run_at?: string | null;
  completed_at?: string | null;
  failed_at?: string | null;
  variables?: Record<string, unknown>;
  context?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// ── Queue ─────────────────────────────────────────────────────────────────

/** A single queue item (docs/notification.md "Queue Item Fields" — verbatim field list). */
export interface QueueItem {
  id: string;
  project_id: string;
  log_id: string | null;
  channel: NotificationChannel;
  provider: NotificationProviderName;
  recipient_id: string;
  recipient_ref: string;
  subject: string;
  body: string;
  template_id: string | null;
  template_name?: string;
  template_slug?: string;
  event_id: string | null;
  event_key?: string;
  schedule_id: string | null;
  broadcast_id: string | null;
  source: NotificationSource;
  payload?: Record<string, unknown>;
  status: QueueStatus;
  attempts: number;
  max_attempts: number;
  next_attempt_at?: string | null;
  started_at: string | null;
  completed_at: string | null;
  worker_id?: string;
  execution_time_ms?: number;
  provider_response?: string;
  last_error?: string;
  scheduled_for?: string | null;
  retry_delay_secs?: number;
  created_at: string;
  updated_at: string;
}

/**
 * A permanent delivery history entry. docs/notification.md ("Get Queue
 * History") states the history response "shape is identical" to a queue
 * item, so `NotificationLog` is declared as an alias rather than a
 * duplicated, potentially-drifting interface.
 */
export type NotificationLog = QueueItem;

/** `data` payload of `GET /queue/statistics` (docs/notification.md "Get Queue Statistics"). */
export interface QueueStatistics {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  cancelled: number;
  total: number;
  by_channel: Partial<Record<NotificationChannel, number>>;
  by_source: Partial<Record<NotificationSource, number>>;
  by_provider: Partial<Record<NotificationProviderName, number>>;
}

/** `data` payload of `GET /queue/worker` (docs/notification.md "Get Worker Status"). */
export interface QueueWorkerStatus {
  running: boolean;
  worker_id: string;
  started_at: string;
  last_heartbeat: string;
  processed_total: number;
  processed_since_start: number;
  currently_processing: number;
}

// ── Devices ───────────────────────────────────────────────────────────────

/**
 * A registered push device. docs/notification.md ("Devices") documents the
 * request bodies for register/list/update/unregister but shows no JSON
 * response example. `id`, `is_active`, `created_at`, and `updated_at` are
 * included here because every other stored resource in this document
 * (Schedules, Templates, Queue items, Inbox items, Preferences) follows this
 * exact identity/timestamp/soft-state shape — not because the fields are
 * independently documented for Devices specifically.
 */
export interface Device {
  id: string;
  user_id: string;
  device_token: string;
  platform: DevicePlatform;
  provider?: DeviceProviderName;
  app_version?: string;
  device_model?: string;
  is_active?: boolean;
  created_at: string;
  updated_at: string;
}

// ── Preferences ───────────────────────────────────────────────────────────

/** Per-user notification preferences (docs/notification.md "Preferences" / "Notification Preferences (Enterprise)"). */
export interface NotificationPreference {
  id?: string;
  user_id: string;
  project_id?: string;
  receive_notifications: boolean;
  inapp_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  push_enabled: boolean;
  timezone: string;
  delivery_frequency: DeliveryFrequency;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  sound_settings?: SoundSetting;
  badge_enabled?: boolean;
  created_at?: string;
  updated_at: string;
}

/** `{value, label}` option returned by `GET /preferences/timezones` (docs/notification.md "Get Timezones"). */
export interface TimezoneOption {
  value: string;
  label: string;
}

/** `{value, label}` option returned by `GET /preferences/languages`. */
export interface LanguageOption {
  value: string;
  label: string;
}

/** One notification category returned by `GET /preferences/categories` with its state for the user. */
export interface PreferenceCategory {
  key: string;
  name: string;
  /** Current state of this category for the user. */
  enabled: boolean;
}

/** `{value, label, description}` option returned by `GET /preferences/frequencies` (docs/notification.md "Get Delivery Frequencies"). */
export interface DeliveryFrequencyOption {
  value: DeliveryFrequency;
  label: string;
  description: string;
}

// ── Channels ──────────────────────────────────────────────────────────────

/** One delivery channel as returned by `GET /channels` / `GET /channels/:channel` (backend `ChannelDetail`). */
export interface ChannelDetail {
  channel: NotificationChannel;
  name: string;
  description: string;
  /** Whether the channel is enabled in the project's settings. */
  enabled: boolean;
}

// ── Providers ─────────────────────────────────────────────────────────────

/** A single channel's provider configuration (docs/notification.md "Get Available Providers"). */
export interface ProviderConfig {
  provider: string;
  configured: boolean;
}

/** `data` payload of `GET /providers` — keyed by channel. */
export type ProviderConfigMap = Record<NotificationChannel, ProviderConfig>;

/** `data` payload of `GET /providers/status` — keyed by channel (docs/notification.md "Get Provider Status"). */
export type ProviderStatusMap = Record<NotificationChannel, { configured: boolean }>;

/** Alias kept for the mission's documented type name; identical shape to `ProviderConfig`. */
export type Provider = ProviderConfig;

// ── Analytics ─────────────────────────────────────────────────────────────

export interface AnalyticsChannelStats {
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  delivery_rate: number;
  average_delivery_time_ms: number;
}

export interface AnalyticsDailyEntry {
  date: string;
  channel: NotificationChannel;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  delivery_rate: number;
  average_delivery_time: number;
}

export interface AnalyticsQueueStats {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  retried: number;
}

export interface AnalyticsFunnel {
  triggered: number;
  queued: number;
  processing: number;
  delivered: number;
  failed: number;
  skipped: number;
}

export interface AnalyticsFailureBreakdown {
  provider_error?: number;
  channel_disabled?: number;
  channel_not_configured?: number;
  template_not_found?: number;
  invalid_token?: number;
  no_device?: number;
  quiet_hours?: number;
  render_error?: number;
  user_preference_disabled?: number;
}

export interface AnalyticsTopTemplate {
  template_id: string;
  template_name: string;
  slug: string;
  channel: NotificationChannel;
  total_sent: number;
  delivery_rate: number;
}

export interface AnalyticsTopEvent {
  event_key: string;
  event_name: string;
  trigger_count: number;
  delivery_rate: number;
}

export interface AnalyticsCategoryStats {
  sent: number;
  delivered: number;
  failed: number;
  delivery_rate: number;
}

export interface AnalyticsPerformance {
  average_delivery_time_ms: number;
  fastest_channel: NotificationChannel;
  slowest_channel: NotificationChannel;
  peak_hour: number;
  highest_volume_day: string;
}

/** `data` payload of `GET /analytics` (docs/notification.md "Analytics" — Response Schema, in full). */
export interface Analytics {
  total_sent: number;
  total_delivered: number;
  total_failed: number;
  total_skipped: number;
  total_opened: number;
  total_clicked: number;
  delivery_rate: number;
  success_rate: number;
  average_delivery_time_ms: number;
  queue_size: number;
  active_channels: number;
  daily: AnalyticsDailyEntry[];
  by_channel: Partial<Record<NotificationChannel, AnalyticsChannelStats>>;
  queue: AnalyticsQueueStats;
  funnel: AnalyticsFunnel;
  failure_breakdown: AnalyticsFailureBreakdown;
  top_templates: AnalyticsTopTemplate[];
  top_events: AnalyticsTopEvent[];
  by_category: Record<string, AnalyticsCategoryStats>;
  performance: AnalyticsPerformance;
}
