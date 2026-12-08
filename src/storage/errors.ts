import {
  isAuthorizationPolicyError,
  AuthenticationError,
  ConflictError,
  NetworkError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ServerError,
  SupersoError,
  ValidationError,
} from '../errors/index.js';

/**
 * Storage-specific error hierarchy, normalized from docs/storage.md "Error
 * Reference" (`{success:false, message, error: CODE}` envelope) and the
 * Multipart Upload Requirements' documented response table. Every submodule
 * routes its HTTP calls through `withStorageErrors()` below so application
 * code only ever sees these types — never a raw fetch/Response error or the
 * backend's `{success, message, error}` body.
 *
 * `AuthenticationError`, `PermissionError`, `ValidationError`,
 * `NotFoundError`, `ConflictError`, `RateLimitError`, `ServerError`, and
 * `NetworkError` are reused as-is from the shared SDK error hierarchy
 * (re-exported below) rather than duplicated as Storage-specific subclasses.
 */
export {
  AuthenticationError,
  ConflictError,
  NetworkError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ServerError,
  ValidationError,
};

/** Base class for every Storage-domain error. Carries the documented machine-readable `error` code when present. */
export class StorageError extends SupersoError {
  constructor(message: string, status?: number, code?: string, details?: unknown) {
    super({ message, status, code, details });
    this.name = 'StorageError';
  }
}

/** A `storage.bucket.*` operation failed (e.g. `BUCKET_NAME_TAKEN`, bucket not found/not active). */
export class BucketError extends StorageError {
  constructor(message = 'The bucket operation failed.', status?: number, details?: unknown) {
    super(message, status, 'BUCKET_ERROR', details);
    this.name = 'BucketError';
  }
}

/** A `storage.file.upload()` call failed for a reason other than quota or malformed multipart (e.g. `MIME_NOT_ALLOWED`, `FILE_TOO_LARGE`, provider upload failure). */
export class UploadError extends StorageError {
  constructor(message = 'The file upload failed.', status?: number, details?: unknown) {
    super(message, status, 'UPLOAD_ERROR', details);
    this.name = 'UploadError';
  }
}

/**
 * The bucket's configured delivery provider (Cloudinary/S3/Local) is not
 * configured, not enabled, or returned an error (`422 PROVIDER_NOT_CONFIGURED`,
 * `500 PROVIDER_ERROR` — docs/storage.md "Project Provider Configuration").
 * Named `StorageProviderError` (not bare `ProviderError`) because that name
 * is already exported by the Notification module.
 */
export class StorageProviderError extends StorageError {
  constructor(message = 'The storage provider is unavailable.', status?: number, details?: unknown) {
    super(message, status, 'PROVIDER_ERROR', details);
    this.name = 'StorageProviderError';
  }
}

/** `413 QUOTA_EXCEEDED` — an upload would push a Limited bucket's `used_bytes` past `quota_bytes`. */
export class QuotaExceededError extends StorageError {
  constructor(message = 'This upload would exceed the bucket quota.', details?: unknown) {
    super(message, 413, 'QUOTA_EXCEEDED', details);
    this.name = 'QuotaExceededError';
  }
}

/**
 * The multipart request itself was rejected before any field was read —
 * `415 Unsupported Media Type` (wrong Content-Type) or `400` with an
 * `invalid multipart/form-data body` message (bad/missing boundary,
 * truncated body) — docs/storage.md "Multipart Upload Requirements".
 */
export class MultipartError extends StorageError {
  constructor(message = 'The multipart upload request was malformed.', status?: number, details?: unknown) {
    super(message, status, 'MULTIPART_ERROR', details);
    this.name = 'MultipartError';
  }
}

type StorageErrorConstructor = new (message: string, status?: number, details?: unknown) => StorageError;

/**
 * Re-throws any error caught from a Storage HTTP call as the given
 * domain-specific `StorageError` subclass, preserving the status/code/
 * details the shared `HttpClient` already extracted — except for
 * `413 QUOTA_EXCEEDED`, which always becomes `QuotaExceededError`
 * regardless of which submodule threw it, since that failure mode is
 * unambiguous and channel-agnostic. Mirrors `withNotificationErrors` in
 * notification/errors.ts and `withRealtimeRestErrors` in realtime/errors.ts.
 */
export async function withStorageErrors<T>(operation: () => Promise<T>, ErrorClass: StorageErrorConstructor): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isAuthorizationPolicyError(err) || err instanceof AuthenticationError || err instanceof PermissionError || err instanceof RateLimitError || err instanceof NetworkError) {
      throw err;
    }
    if (err instanceof SupersoError) {
      if (err.status === 413) {
        throw new QuotaExceededError(err.message, err.details);
      }
      throw new ErrorClass(err.message, err.status, err.details);
    }
    throw new ErrorClass(err instanceof Error ? err.message : 'Unknown storage error.');
  }
}
