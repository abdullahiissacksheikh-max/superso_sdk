/**
 * Domain types for the Storage module, mirrored from docs/storage.md. Names
 * follow the `AuthUser`/`DatabaseDocument`/`NotificationLog` convention used
 * by every other module: a bare noun is used only when it doesn't collide
 * with a DOM/ES global (`File` is a DOM global — hence `StorageFile`, never
 * bare `File`) or with another module's already-exported type (`Provider` /
 * `ProviderConfig` are already exported by the Notification module — see
 * notification/types.ts — so Storage's equivalent is `StorageProviderConfig`).
 *
 * A note on scope: docs/storage.md documents two separate authentication
 * models — the SDK API (`X-API-Key`, `/v1/storage/*`, what this module
 * calls) and the Admin Dashboard API (`Authorization: Bearer <admin_jwt>`,
 * `/api/v1/projects/:projectId/storage/*`). Signed URL Tokens, Provider
 * Configuration (write), Usage, Activity Logs, and Webhooks are documented
 * *only* under the Admin API — the SDK's `X-API-Key`-authenticated route
 * table (confirmed against
 * `backend/internal/modules/storage/sdk/routes/sdk_storage_routes.go`) has
 * no endpoints for any of them. Per an explicit scope decision, this SDK
 * does not expose callable methods for those — see bucket.ts/file.ts/
 * chunked.ts for what IS implemented. The data-shape types for the
 * Admin-only resources are still declared below (they mirror documented
 * JSON schemas exactly) so consumers that receive one of these objects
 * through another channel (e.g. a dashboard app built on this same
 * package) have a strict type to use — but no SDK method returns them.
 */

// ── Shared enums ─────────────────────────────────────────────────────────

export type StorageVisibility = 'public' | 'private';

export type StorageProviderName = 'cloudinary' | 's3' | 'local';

/** Chunked upload session lifecycle (docs/storage.md "Chunked Uploads" — Session object). */
export type UploadSessionStatus = 'pending' | 'in_progress' | 'complete' | 'failed' | 'expired';

/** `actor_type` on an activity log entry (docs/storage.md "Activity Logs"). */
export type StorageActorType = 'admin' | 'sdk_user' | 'system';

/** `action` on an activity log entry (docs/storage.md "Activity Logs"). */
export type StorageLogAction = 'upload' | 'delete' | 'download' | 'update' | 'access';

/** Realtime event names broadcast on the `"storage"` channel (docs/storage.md "Real-time Events" / "Webhooks"). */
export type StorageRealtimeEvent = 'file.uploaded' | 'file.deleted';

/** Every event a webhook may subscribe to (docs/storage.md "Webhooks" — a superset of the realtime events). */
export type StorageWebhookEvent = 'file.uploaded' | 'file.deleted' | 'file.updated' | 'bucket.created' | 'bucket.deleted';

// ── Buckets ───────────────────────────────────────────────────────────────

/**
 * A storage bucket (docs/storage.md "Buckets" — Bucket object). `quota_bytes`
 * is `null` and `is_unlimited` is `true` for a bucket with no storage cap —
 * see [Quota — Unlimited and Limited Buckets] in the doc. Consumers must
 * branch on `is_unlimited`, never on `quota_bytes` being falsy, to decide
 * how to render capacity.
 */
export interface StorageBucket {
  id: string;
  project_id: string;
  name: string;
  description?: string | null;
  visibility: StorageVisibility;
  max_file_size: number;
  allowed_types: string[];
  quota_bytes: number | null;
  is_unlimited: boolean;
  used_bytes: number;
  used_percent: number;
  file_count: number;
  retention_days?: number | null;
  provider: StorageProviderName;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ── Files ─────────────────────────────────────────────────────────────────

/**
 * A stored file (docs/storage.md "Files" — File object). Named `StorageFile`
 * rather than bare `File` because `File` is a DOM global.
 */
export interface StorageFile {
  id: string;
  project_id: string;
  bucket_id: string;
  name: string;
  path: string;
  mime_type: string;
  size_bytes: number;
  size_human?: string;
  checksum?: string;
  provider: StorageProviderName;
  provider_id?: string;
  provider_url?: string;
  cdn_url: string;
  thumbnail_url?: string | null;
  width?: number | null;
  height?: number | null;
  duration_secs?: number | null;
  format?: string;
  tags: string[];
  metadata: Record<string, unknown>;
  is_public: boolean;
  uploaded_by?: string | null;
  created_at: string;
  updated_at: string;
}

// ── Chunked uploads ───────────────────────────────────────────────────────

/** A chunked upload session (docs/storage.md "Chunked Uploads" — Session object). Exposed at `storage.uploads`. */
export interface UploadSession {
  id: string;
  project_id: string;
  bucket_id: string;
  file_name: string;
  mime_type: string;
  total_size: number;
  chunk_size: number;
  total_chunks: number;
  uploaded_chunks: number;
  received_bytes: number;
  progress: number;
  status: UploadSessionStatus;
  file_id: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

// ── Reference-only types (Admin API — no SDK method exposes these) ────────

/**
 * A per-file signed URL access token (docs/storage.md "Signed URL Tokens
 * (per-file)" — Token object). Managed exclusively via the Admin Dashboard
 * API (`Authorization: Bearer <admin_jwt>`); there is no `X-API-Key` route
 * for creating, listing, or revoking these, so `storage.tokens` is not
 * exposed by this SDK. Declared here only so a type is available for any
 * `SignedToken` object a consumer application obtains through another
 * channel.
 */
export interface StorageSignedToken {
  id: string;
  file_id: string;
  token: string;
  signed_url: string;
  max_downloads: number | null;
  download_count: number;
  ip_whitelist: string[];
  expires_at: string;
  is_revoked: boolean;
  created_at: string;
}

/**
 * A project's provider configuration (docs/storage.md "Project Provider
 * Configuration" / "Provider Configuration" — Provider config object).
 * Reading and writing this is Admin-Dashboard-only (`GET`/`PUT /providers`
 * under `/api/v1/projects/:projectId/storage`) — there is no `X-API-Key`
 * equivalent, so `storage.providers` is not exposed by this SDK. Named
 * `StorageProviderConfig` (not bare `Provider`/`ProviderConfig`) because
 * those names are already exported by the Notification module.
 */
export interface StorageProviderConfig {
  id: string;
  project_id: string;
  provider: StorageProviderName;
  is_enabled: boolean;
  is_default: boolean;
  config: CloudinaryConfig | Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/** Cloudinary's provider config shape (docs/storage.md "Cloudinary Provider Configuration" — Database storage). Unsigned-upload only: no `api_key`/`api_secret`. */
export interface CloudinaryConfig {
  cloud_name: string;
  upload_preset: string;
}

/**
 * Aggregated storage usage statistics (docs/storage.md "Usage" — response
 * shape). `GET /usage` is Admin-Dashboard-only — there is no `X-API-Key`
 * equivalent under `/v1/storage/*`, so `storage.usage` is not exposed by
 * this SDK.
 */
export interface StorageUsage {
  total_files: number;
  total_bytes: number;
  total_bytes_human?: string;
  total_buckets: number;
  total_bandwidth: number;
  uploads_today: number;
  bytes_uploaded_today: number;
  quota_used_percent: number;
  has_unlimited_bucket: boolean;
  daily: StorageDailyUsage[];
}

/** One entry of `StorageUsage.daily[]` (docs/storage.md "Usage"). */
export interface StorageDailyUsage {
  date: string;
  uploads_count: number;
  deletes_count: number;
  bytes_uploaded: number;
  bytes_deleted: number;
  bandwidth_bytes: number;
  transformations: number;
}

/**
 * An immutable audit log entry (docs/storage.md "Activity Logs" — Log
 * object). `GET /logs` is Admin-Dashboard-only, so `storage.logs` is not
 * exposed by this SDK.
 */
export interface StorageActivityLog {
  id: string;
  project_id: string;
  bucket_id?: string | null;
  file_id?: string | null;
  actor_type: StorageActorType;
  actor_id?: string | null;
  action: StorageLogAction;
  resource_type: string;
  resource_id: string;
  ip_address?: string;
  status: 'success' | 'failure';
  error_message?: string | null;
  created_at: string;
}

/**
 * A registered outbound webhook (docs/storage.md "Webhooks" — Webhook
 * object). Managed exclusively via the Admin Dashboard API, so
 * `storage.webhooks` is not exposed by this SDK.
 */
export interface StorageWebhook {
  id: string;
  project_id: string;
  name: string;
  url: string;
  events: StorageWebhookEvent[];
  is_active: boolean;
  failure_count: number;
  last_fired_at?: string | null;
  last_status?: string | null;
  created_at: string;
  updated_at: string;
}
