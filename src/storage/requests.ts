/**
 * Request DTOs for the Storage module, mirrored field-for-field from
 * docs/storage.md's SDK API section (`/v1/storage/*`, `X-API-Key`).
 */

import { StorageProviderName, StorageVisibility } from './types.js';

// ── Buckets ───────────────────────────────────────────────────────────────

/**
 * `POST /v1/storage/buckets` request body (docs/storage.md "Buckets" —
 * Create bucket). `quota_bytes` is optional — omit it (or send `null`) for
 * an Unlimited bucket (the default); send a positive byte count to cap it.
 * See "Quota — Unlimited and Limited Buckets".
 */
export interface CreateBucketRequest {
  name: string;
  provider: StorageProviderName;
  description?: string;
  visibility?: StorageVisibility;
  max_file_size?: number;
  allowed_types?: string[];
  quota_bytes?: number | null;
  retention_days?: number;
}

/**
 * `PATCH /v1/storage/buckets/:bucketId` request body — all fields optional
 * (docs/storage.md "Buckets" — Update bucket). Omitting `quota_bytes`
 * leaves the current limit unchanged; sending `null`, `0`, or a negative
 * number makes the bucket Unlimited.
 */
export interface UpdateBucketRequest {
  name?: string;
  description?: string;
  visibility?: StorageVisibility;
  max_file_size?: number;
  allowed_types?: string[];
  quota_bytes?: number | null;
  retention_days?: number | null;
  provider?: StorageProviderName;
  is_active?: boolean;
}

/** `GET /v1/storage/buckets` — no documented query parameters beyond pagination-free full listing. */
export type ListBucketsParams = Record<string, never>;

// ── Files ─────────────────────────────────────────────────────────────────

/** `GET /v1/storage/buckets/:bucketId/files` query parameters (docs/storage.md "List files"). */
export interface ListFilesParams {
  limit?: number;
  offset?: number;
}

/**
 * Options accepted by `storage.file.upload()`, mapped onto the multipart
 * form fields documented for `POST /v1/storage/files/upload`
 * (docs/storage.md "Upload file" / "Multipart Upload Requirements"). The
 * SDK builds the `FormData` — developers never construct it themselves.
 */
export interface UploadFileOptions {
  bucketId: string;
  path?: string;
  visibility?: StorageVisibility;
  metadata?: Record<string, unknown>;
  tags?: string[];
  /** Explicit filename override. Only needed when `file` is a raw `ArrayBuffer`/`Uint8Array` with no inherent name. */
  filename?: string;
}

// ── Chunked uploads ───────────────────────────────────────────────────────

/**
 * `POST /v1/storage/uploads` request body (docs/storage.md "Chunked
 * Uploads" — Initiate). For large files (>100 MB): initiate a session, then
 * upload chunks (chunk transport itself is not documented under the
 * `X-API-Key` SDK API — only session initiation and status polling are).
 */
export interface InitiateUploadRequest {
  bucket_id: string;
  file_name: string;
  mime_type: string;
  total_size: number;
  chunk_size: number;
  path?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

// ── File access tokens ────────────────────────────────────────────────────────

/**
 * Options for `storage.file.createToken()`.
 * Maps onto `POST /v1/storage/files/:fileId/tokens`.
 */
export interface CreateTokenOptions {
  /** TTL in seconds (default 3600). */
  expiresIn?: number;
  /** Maximum allowed downloads (omit for unlimited). */
  maxDownloads?: number;
  /** IP addresses allowed to use this token. */
  ipWhitelist?: string[];
}
