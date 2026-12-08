/**
 * Request DTOs for the Notification module, mirrored field-for-field from
 * docs/notification.md. Every field documented as accepted by a given
 * endpoint is represented here — nothing more, nothing less.
 */

import {
  BroadcastTargetMode,
  DeliveryFrequency,
  DevicePlatform,
  DeviceProviderName,
  InboxSort,
  NotificationChannel,
  QueueSortBy,
  QueueStatus,
  NotificationProviderName,
  NotificationSource,
  ScheduleRecipientType,
  ScheduleStatus,
  ScheduleType,
  SoundSetting,
  SortDirection,
  TemplateVariable,
} from './types.js';

// ── Send ──────────────────────────────────────────────────────────────────

/** `POST /send` request body (docs/notification.md "Send a Notification"). */
export interface NotificationSendRequest {
  channel: NotificationChannel;
  recipient_id: string;
  recipient_ref?: string;
  template_id?: string;
  subject?: string;
  body?: string;
  variables?: Record<string, unknown>;
  context?: Record<string, unknown>;
  action_url?: string;
  image_url?: string;
  icon?: string;
  category?: string;
  scheduled_for?: string;
  metadata?: Record<string, unknown>;
}

// ── Broadcast ─────────────────────────────────────────────────────────────

/** `POST /broadcast` request body (docs/notification.md "Broadcast" — Request). */
export interface BroadcastRequest {
  target_mode?: BroadcastTargetMode;
  channel: NotificationChannel;
  recipient_ids?: string[];
  template_id?: string;
  subject?: string;
  body?: string;
  variables?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

// ── Trigger ───────────────────────────────────────────────────────────────

/** `POST /trigger` request body (docs/notification.md "Trigger Event"). */
export interface TriggerRequest {
  event_key: string;
  recipient_id: string;
  recipient_ref?: string;
  context?: Record<string, unknown>;
  dry_run?: boolean;
  channels?: NotificationChannel[];
}

// ── Inbox ─────────────────────────────────────────────────────────────────

/**
 * Query parameters shared by every `GET /inbox*` list endpoint
 * (docs/notification.md "List Inbox — All Items" / "Project-wide" /
 * "User-specific").
 */
export interface InboxListParams {
  user_id?: string;
  limit?: number;
  offset?: number;
  unread?: boolean;
  archived?: boolean;
  starred?: boolean;
  category?: string;
  search?: string;
  sort?: InboxSort;
  created_after?: string;
  created_before?: string;
}

/** `GET /inbox/count` query parameters (docs/notification.md "Inbox Counts"). */
export interface InboxCountParams {
  user_id?: string;
}

/** `GET /inbox/categories` query parameters (docs/notification.md "Inbox Categories"). */
export interface InboxCategoriesParams {
  user_id?: string;
}

/** `GET /inbox/history` query parameters (docs/notification.md "Inbox History"). */
export interface InboxHistoryParams {
  user_id?: string;
  limit?: number;
  offset?: number;
}

/** `GET /inbox/search` query parameters (docs/notification.md "Full-text Search"). */
export interface InboxSearchParams {
  user_id?: string;
  q: string;
  limit?: number;
  offset?: number;
}

/** Body of `PATCH /inbox/read-all`, `/archive-all`, and `DELETE /inbox/delete-all`. `user_id` is optional with a signed-in user (the backend takes it from the token, 403 `FORBIDDEN_USER` if it differs); required for a trusted server key. */
export interface InboxUserScopedRequest {
  user_id?: string;
}

// ── Templates ─────────────────────────────────────────────────────────────

/** `GET /templates` query parameters (docs/notification.md "List Templates"). */
export interface TemplateListParams {
  channel?: NotificationChannel;
  limit?: number;
  offset?: number;
}

/** `POST /templates` request body (docs/notification.md "Create Template"). */
export interface TemplateCreateRequest {
  name: string;
  slug: string;
  channel: NotificationChannel;
  subject?: string;
  body: string;
  variables?: TemplateVariable[];
  is_active?: boolean;
}

/** `PUT /templates/:id` request body — all fields optional (docs/notification.md "Update Template"). */
export interface TemplateUpdateRequest {
  name?: string;
  slug?: string;
  channel?: NotificationChannel;
  subject?: string;
  body?: string;
  variables?: TemplateVariable[];
  is_active?: boolean;
}

// ── Schedules ─────────────────────────────────────────────────────────────

/** `GET /schedules` query parameters (docs/notification.md "List Schedules"). */
export interface ScheduleListParams {
  status?: ScheduleStatus;
  limit?: number;
  offset?: number;
}

/** `POST /schedules` request body (docs/notification.md "Create Schedule"). */
export interface ScheduleCreateRequest {
  name: string;
  channel: NotificationChannel;
  template_id?: string;
  recipient_type: ScheduleRecipientType;
  recipient_ref?: string;
  schedule_type: ScheduleType;
  cron_expression?: string;
  run_at?: string;
  timezone?: string;
  max_runs?: number;
  variables?: Record<string, unknown>;
  context?: Record<string, unknown>;
}

/** `PATCH /schedules/:id` request body — updatable fields only (docs/notification.md "Update Schedule"). */
export interface ScheduleUpdateRequest {
  name?: string;
  cron_expression?: string;
  status?: ScheduleStatusUpdate;
  max_runs?: number;
  variables?: Record<string, unknown>;
}

/** `status` values accepted by `PATCH /schedules/:id` (pause/resume — docs/notification.md "Update Schedule"). */
export type ScheduleStatusUpdate = 'active' | 'paused' | 'cancelled';

// ── Events ────────────────────────────────────────────────────────────────

/** One entry of `templates[]` on Create/Update Event and Map Templates requests. */
export interface EventTemplateMappingInput {
  channel: NotificationChannel;
  template_slug: string;
}

/** `GET /events` query parameters (docs/notification.md "List Events"). */
export interface EventListParams {
  is_active?: boolean;
  category?: string;
  limit?: number;
  offset?: number;
}

/**
 * `POST /events` request body (docs/notification.md "Create Event").
 * `templates` is optional — omit it or send `[]` to create the event without
 * any channel mapped yet (Workflow A); populate it to map channels at
 * creation time (Workflow B). Neither is required by the backend.
 */
export interface EventCreateRequest {
  event_key: string;
  name: string;
  description?: string;
  category?: string;
  is_active?: boolean;
  templates?: EventTemplateMappingInput[];
}

/** `PUT`/`PATCH /events/:id` request body — all fields optional (docs/notification.md "Update Event"). */
export interface EventUpdateRequest {
  name?: string;
  description?: string;
  category?: string;
  is_active?: boolean;
  templates?: EventTemplateMappingInput[];
}

/** `PATCH /events/:id/status` request body (docs/notification.md "Update Event Status"). */
export interface EventStatusUpdateRequest {
  active: boolean;
}

/**
 * `POST /events/:id/test` request body (backend `TestEventRequest`).
 * `recipient_id` is required. `dry_run` is NOT defaulted by the backend —
 * omit it (or send `false`) and the event is really delivered; send
 * `dry_run: true` to only render templates and evaluate channels.
 */
export interface EventTestRequest {
  recipient_id: string;
  recipient_ref?: string;
  context?: Record<string, unknown>;
  channels?: NotificationChannel[];
  dry_run?: boolean;
}

/** `GET /events/:id/history` query parameters (docs/notification.md "Event History"). */
export interface EventHistoryParams {
  limit?: number;
  offset?: number;
}

// ── Queue ─────────────────────────────────────────────────────────────────

/**
 * Query parameters shared by `GET /queue` and `GET /queue/history`
 * (docs/notification.md "Queue — REST API Reference" / "Filters and Pagination").
 */
export interface QueueListParams {
  status?: QueueStatus;
  channel?: NotificationChannel;
  source?: NotificationSource;
  provider?: NotificationProviderName;
  template_id?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: QueueSortBy;
  sort_dir?: SortDirection;
  limit?: number;
  offset?: number;
}

// ── Devices ───────────────────────────────────────────────────────────────

/**
 * `POST /devices` request body (docs/notification.md "Register Device").
 * `user_id` is optional since 0.7.0: with a signed-in user the backend takes
 * it from the access token (a different id → 403 `FORBIDDEN_USER`); only a
 * trusted server key without a token names the user.
 */
export interface DeviceRegisterRequest {
  user_id?: string;
  device_token: string;
  platform: DevicePlatform;
  provider?: DeviceProviderName;
  app_version?: string;
  device_model?: string;
}

/**
 * `GET /devices` query parameters (docs/notification.md "List Devices").
 * With a signed-in user the list is that user's devices; `user_id` (another
 * user) or a project-wide list needs a trusted server key.
 */
export interface DeviceListParams {
  user_id?: string;
  limit?: number;
  offset?: number;
}

/** `PATCH /devices/:deviceId` request body — all fields optional (docs/notification.md "Update Device"). */
export interface DeviceUpdateRequest {
  device_token?: string;
  app_version?: string;
  device_model?: string;
}

// ── Preferences ───────────────────────────────────────────────────────────

/**
 * Query parameters shared by the project-wide preference list endpoints
 * (docs/notification.md "List Preferences — All Users" / "Project-wide").
 */
export interface PreferenceListParams {
  search?: string;
  channel?: NotificationChannel;
  enabled?: boolean;
  limit?: number;
  offset?: number;
}

/**
 * `GET /preferences?user_id=` query parameter (docs/notification.md "Get
 * Preferences — User-specific"). `user_id` is optional since 0.7.0: with a
 * signed-in user the backend takes it from the access token.
 */
export interface PreferenceGetParams {
  user_id?: string;
}

/**
 * `PATCH /preferences` request body — every field optional (docs/notification.md
 * "Update Preferences"). `user_id` is optional since 0.7.0: with a signed-in
 * user the backend takes it from the access token.
 */
export interface PreferenceUpdateRequest {
  user_id?: string;
  receive_notifications?: boolean;
  inapp_enabled?: boolean;
  push_enabled?: boolean;
  email_enabled?: boolean;
  sms_enabled?: boolean;
  quiet_hours_enabled?: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  timezone?: string;
  delivery_frequency?: DeliveryFrequency;
  sound_settings?: SoundSetting;
  badge_enabled?: boolean;
}

/**
 * `POST /preferences/preview` request body (backend
 * `PreviewPreferencesRequest`). `user_id` is optional: with a signed-in end
 * user the backend takes it from the access token; send it only when a
 * trusted server key evaluates another user.
 */
export interface PreferencePreviewRequest {
  user_id?: string;
  channel?: NotificationChannel;
  category?: string;
}

/** `POST /preferences/reset` request body (docs/notification.md "Reset Preferences"). `user_id` optional since 0.7.0 (see `PreferenceGetParams`). */
export interface PreferenceResetRequest {
  user_id?: string;
}

// ── Analytics ─────────────────────────────────────────────────────────────

/** `GET /analytics` query parameters (docs/notification.md "Analytics" — Query Parameters). */
export interface AnalyticsParams {
  days?: number;
  channel?: NotificationChannel | 'all';
}
