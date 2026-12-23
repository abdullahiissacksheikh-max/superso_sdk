/**
 * Response DTOs for the Storage module — the `data` payload shape of each
 * endpoint's success envelope (the envelope itself is the shared
 * `ApiResponse<T>` from ../types).
 */

import { StorageFile } from './types.js';

/**
 * `data` payload of `GET /v1/storage/buckets/:bucketId/files`
 * (docs/storage.md "Files" — List files, shown verbatim for this endpoint).
 */
export interface ListFilesResult {
  files: StorageFile[];
  total: number;
  limit: number;
  offset: number;
}

/**
 * Generic confirmation payload for mutations that don't return the mutated
 * resource (docs/storage.md never shows a response body for `DELETE
 * /buckets/:bucketId` or `DELETE /files/:fileId` beyond the standard
 * `{success, message}` envelope).
 */
export interface StorageActionResult {
  /** `true` once the bucket or file is deleted. This is what the API returns. */
  deleted?: boolean;
  /** @deprecated Never sent by the API. Use {@link deleted}. */
  success?: boolean;
  message?: string;
}
