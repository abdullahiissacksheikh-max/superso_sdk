import { NetworkError, RateLimitError, SupersoError, ValidationError } from '../errors/index.js';

/**
 * Database-specific error hierarchy, normalized from docs/database.md §18
 * (Error Codes). Every Database module method routes its HTTP call through
 * `withDatabaseErrors()`, so there is exactly one place raw HTTP failures
 * are translated into these types — no submodule reimplements this mapping.
 *
 * `ValidationError`, `RateLimitError`, and `NetworkError` are reused as-is
 * from the shared SDK error hierarchy (re-exported below) rather than
 * duplicated as Database-specific subclasses.
 */
export { NetworkError, RateLimitError, ValidationError };

/** Base class for every Database-domain error. Carries the documented machine-readable `error.code`. */
export class DatabaseError extends SupersoError {
  readonly errorCode?: string;

  constructor(message: string, errorCode?: string, status?: number, details?: unknown) {
    super({ message, status, code: errorCode, details });
    this.name = 'DatabaseError';
    this.errorCode = errorCode;
  }
}

/** `404 COLLECTION_NOT_FOUND` — the target collection does not exist. */
export class CollectionNotFoundError extends DatabaseError {
  constructor(message = 'Collection not found.', details?: unknown) {
    super(message, 'COLLECTION_NOT_FOUND', 404, details);
    this.name = 'CollectionNotFoundError';
  }
}

/** `404 DOCUMENT_NOT_FOUND` — the target document does not exist or has been soft-deleted. */
export class DocumentNotFoundError extends DatabaseError {
  constructor(message = 'Document not found.', details?: unknown) {
    super(message, 'DOCUMENT_NOT_FOUND', 404, details);
    this.name = 'DocumentNotFoundError';
  }
}

/** `403 ACCESS_DENIED` / `403 FORBIDDEN` — denied by security rules or insufficient API key permission. */
export class PermissionDeniedError extends DatabaseError {
  constructor(message = 'This operation was denied.', details?: unknown) {
    super(message, 'ACCESS_DENIED', 403, details);
    this.name = 'PermissionDeniedError';
  }
}

/** `400 RESERVED_FIELD_CONFLICT` — the `data` payload contains a top-level key matching a reserved system *identity* field name (`id`, `doc_id`, `collection`, `path`, `project_id`, `version`, `size_bytes`, `created_by`, `updated_by`, `is_deleted` — docs/database.md's Architecture Principles, Principle 2). Note `created_at`/`updated_at`/`deleted_at` are NOT reserved — they may always be sent inside `data` as client-supplied event timestamps, alongside the server's own top-level metadata of the same name. */
export class ReservedFieldConflictError extends DatabaseError {
  constructor(message = 'Payload contains a reserved system field.', details?: unknown) {
    super(message, 'RESERVED_FIELD_CONFLICT', 400, details);
    this.name = 'ReservedFieldConflictError';
  }
}

/** `400 QUERY_PATTERN_INVALID` — a `matches_regex` or `json_path` filter's pattern is malformed. */
export class QueryPatternInvalidError extends DatabaseError {
  constructor(message = 'Query pattern is invalid.', details?: unknown) {
    super(message, 'QUERY_PATTERN_INVALID', 400, details);
    this.name = 'QueryPatternInvalidError';
  }
}

/** `400 COLLECTION_LIMIT_REACHED` — the collection has reached its configured `max_collection_size`. */
export class CollectionLimitReachedError extends DatabaseError {
  constructor(message = 'Collection has reached its maximum allowed document count.', details?: unknown) {
    super(message, 'COLLECTION_LIMIT_REACHED', 400, details);
    this.name = 'CollectionLimitReachedError';
  }
}

/**
 * `400 INDEX_REQUIRED` — the query filters/sorts on a field with no
 * covering index and the collection is large enough that a full scan would
 * be slow (docs/database.md §14). `message` embeds a ready-to-submit index
 * suggestion (JSON, in the platform's real index-creation shape) — parse it
 * out of `message` if you want to act on it programmatically; it is not
 * (yet) surfaced as a separate structured field.
 */
export class IndexRequiredError extends DatabaseError {
  constructor(message = 'Query requires an index.', details?: unknown) {
    super(message, 'INDEX_REQUIRED', 400, details);
    this.name = 'IndexRequiredError';
  }
}

interface RawDatabaseErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

/**
 * Maps a thrown error into the appropriate Database-specific type. Errors
 * thrown by the shared HttpClient are already classified by HTTP status
 * (ValidationError for 400/422, ConflictError for 409, RateLimitError for
 * 429, ServerError for 5xx, etc.) — this only overrides the cases where
 * docs/database.md's `error.code` distinguishes something the shared
 * classification can't: which 404 is a collection vs. a document, and
 * which 403 is a permission denial.
 */
export function mapDatabaseError(err: unknown): SupersoError {
  if (!(err instanceof SupersoError)) {
    return new DatabaseError(err instanceof Error ? err.message : 'Unknown database error.');
  }

  const body = err.details as RawDatabaseErrorBody | undefined;
  const code = body?.error?.code;
  const message = body?.error?.message ?? err.message;

  switch (code) {
    case 'COLLECTION_NOT_FOUND':
      return new CollectionNotFoundError(message, err.details);
    case 'DOCUMENT_NOT_FOUND':
      return new DocumentNotFoundError(message, err.details);
    case 'ACCESS_DENIED':
    case 'FORBIDDEN':
      return new PermissionDeniedError(message, err.details);
    case 'RESERVED_FIELD_CONFLICT':
      return new ReservedFieldConflictError(message, err.details);
    case 'QUERY_PATTERN_INVALID':
      return new QueryPatternInvalidError(message, err.details);
    case 'COLLECTION_LIMIT_REACHED':
      return new CollectionLimitReachedError(message, err.details);
    case 'INDEX_REQUIRED':
      return new IndexRequiredError(message, err.details);
    default:
      // Already correctly classified by the shared client (ValidationError,
      // ConflictError, RateLimitError, ServerError, NetworkError, ...).
      return err;
  }
}

/** Wraps a single Database HTTP call, translating any thrown error through `mapDatabaseError`. */
export async function withDatabaseErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    throw mapDatabaseError(err);
  }
}
