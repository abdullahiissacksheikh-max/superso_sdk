/**
 * Request and response types for the Database module, mirrored exactly
 * from docs/database.md. Names are prefixed with `Database` (matching the
 * `AuthUser`/`AuthSession` convention used by the Auth module) so they never
 * collide with the shared root types or a sibling module's exports once
 * everything is re-exported from the SDK root via `export *`. `Document` in
 * particular is prefixed out of necessity — it would otherwise collide with
 * the global DOM `Document` type.
 */

import { ApiResponse } from '../types/index.js';
import { OrderBy, WhereFilter } from './filters.js';

// ── §6 Collections ────────────────────────────────────────────────────

export interface DatabaseCollection {
  id: string;
  path: string;
  name: string;
  /** Absent (not `null`) for a top-level collection — the backend's `ParentPath *string` field uses `omitempty`. */
  parent_path?: string | null;
  document_count: number;
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

export interface CreateCollectionRequest {
  path: string;
  name?: string;
  parent_path?: string;
}

export interface ListCollectionsQuery {
  parent_path?: string;
}

// ── §7 Documents ──────────────────────────────────────────────────────

/**
 * A stored document. `T` is the shape of the developer-defined `data`
 * field.
 *
 * IMPORTANT — `id` and `doc_id` are two different values that can both
 * look like UUIDs when the project's `default_id_type` setting is
 * `"uuid"` (the default), which makes them easy to mix up:
 *
 * - `doc_id` is the developer-facing document identifier. It is the ONLY
 *   valid identifier for `documents.get()`, `.set()`, `.update()`,
 *   `.patch()`, `.delete()`, and `.restore()` — every one of those methods
 *   resolves the document by `collection + "/" + doc_id` server-side.
 * - `id` is the internal database row UUID. It is returned for reference
 *   (e.g. matching a `database.document.*` realtime event's `data.id` back
 *   to a locally-cached document) but passing it to any of the methods
 *   above as if it were `doc_id` will reliably fail with
 *   `DocumentNotFoundError` — the backend has no lookup path keyed on
 *   `id` at all.
 *
 * Always read `doc_id` — never `id` — when you need to perform a
 * follow-up operation on a document you just created, fetched, or
 * received from a realtime event.
 */
export interface DatabaseDocument<T = Record<string, unknown>> {
  id: string;
  doc_id: string;
  collection: string;
  path: string;
  data: T;
  version: number;
  size_bytes: number;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDocumentRequest {
  doc_id?: string;
  data: Record<string, unknown>;
}

export interface WriteDocumentRequest {
  data: Record<string, unknown>;
}

export interface ListDocumentsQuery {
  limit?: number;
  offset?: number;
}

// ── §10 Batch Operations ─────────────────────────────────────────────────

/** Maximum operations accepted by a single `POST /database/batch` request. */
export const MAX_BATCH_OPERATIONS = 500;

export type DatabaseBatchOperationType = 'create' | 'update' | 'patch' | 'delete';

export interface DatabaseBatchOperation {
  operation: DatabaseBatchOperationType;
  collection: string;
  doc_id?: string;
  data?: Record<string, unknown>;
}

export interface DatabaseBatchRequest {
  operations: DatabaseBatchOperation[];
}

export interface DatabaseBatchResult {
  succeeded: number;
  failed: number;
  errors: string[];
}

// ── §19.15 Bulk Upsert ───────────────────────────────────────────────────

/** A single document entry in a `POST /database/bulk` request. Omit `doc_id` for a server-assigned ID. */
export interface DatabaseBulkUpsertItem {
  doc_id?: string;
  data: Record<string, unknown>;
}

// ── §11 Query System ──────────────────────────────────────────────────────

/** `POST /database/query` request body. */
export interface DatabaseQuery {
  collection: string;
  where?: WhereFilter[];
  order_by?: OrderBy[];
  limit?: number;
  offset?: number;
  select?: string[];
  start_after?: string;
  start_at?: string;
  count?: boolean;
  distinct?: string;
  /**
   * When true, runs a real Postgres `EXPLAIN (ANALYZE, FORMAT JSON)` against
   * this same query and returns diagnostics as `DatabaseQueryResult.explain`
   * (docs/database.md's Query Explain section). Adds one extra database
   * round trip — only set this when actually diagnosing a query, not on
   * every request.
   */
  explain?: boolean;
}

/** Raw `data` payload of a `POST /database/query` response. */
export interface DatabaseQueryResult<T = Record<string, unknown>> {
  documents: DatabaseDocument<T>[];
  total: number;
  has_more: boolean;
  next_cursor: string | null;
  execution_ms?: number;
  index_used?: string | null;
  count?: number;
  /** Present only when the request set `explain: true`. */
  explain?: DatabaseQueryExplain;
}

/**
 * Real Postgres query-plan diagnostics for a single query execution
 * (docs/database.md's Query Explain section). Every field here — except
 * `recommended_index`/`warnings`, which the backend derives by correlating
 * the plan against the index catalog — comes directly off Postgres's own
 * `EXPLAIN (ANALYZE, FORMAT JSON)` output. Never fabricated or estimated
 * client-side.
 */
export interface DatabaseQueryExplain {
  /** Postgres plan node type touching the documents table, e.g. "Seq Scan", "Index Scan", "Bitmap Heap Scan". */
  scan_type: string;
  /** Index name actually used by the planner, if any. */
  index_used?: string | null;
  estimated_cost: number;
  documents_scanned: number;
  documents_returned: number;
  planning_ms: number;
  execution_ms: number;
  /** Full `EXPLAIN (ANALYZE, FORMAT JSON)` output, verbatim, for the complete plan tree. */
  raw_plan: string;
  /**
   * Ready-to-submit index-creation JSON body, present only when the plan
   * shows a sequential scan on a field with no covering index. Parse it to
   * act on it programmatically — see docs/database.md §14's `INDEX_REQUIRED`
   * error, which uses the identical suggestion shape.
   */
  recommended_index?: string | null;
  warnings?: string[];
}

/**
 * `POST /database/count` response (docs/database.md §19.16). Previously
 * this type only carried `count` and the SDK discarded the rest of the
 * backend's response — `total`, `collection`, and `execution_ms` are always
 * present on the wire (see `sdk_query_handler.go`'s `Count` handler), so
 * they're typed and returned here too.
 */
export interface DatabaseCountResult {
  count: number;
  total: number;
  collection: string;
  execution_ms: number;
}

/**
 * `POST /database/exists` "Mode 2" response — query-based existence check
 * (docs/database.md §19.17). Distinct from `documents.exists()`, which
 * covers "Mode 1" (a specific `doc_id` lookup) and returns a plain
 * `boolean`; this shape matches what the backend actually sends when a
 * `where` clause (rather than a `doc_id`) drives the check.
 */
export interface DatabaseExistsResult {
  exists: boolean;
  collection: string;
  execution_ms?: number;
}

// ── Pagination (client-side ergonomics over the raw query/list shape) ──

export type DatabaseCursor = string;

export interface DatabasePagination {
  limit?: number;
  offset?: number;
}

/** Normalized page shape returned by `documents.list()` and query execution. */
export interface DatabasePage<T> {
  items: T[];
  total: number;
  hasMore: boolean;
  nextCursor: DatabaseCursor | null;
  /**
   * Present only when the originating query set `explain: true`
   * (`documents.list()` never sets it — always undefined there).
   */
  explain?: DatabaseQueryExplain;
}

// ── §8 Data Types — sentinels ────────────────────────────────────────────

export const SERVER_TIMESTAMP = '__server_timestamp__' as const;
export type DatabaseServerTimestamp = typeof SERVER_TIMESTAMP;

/** Wire shape of the atomic-increment sentinel: `{"__increment__": N}`. */
export interface DatabaseIncrement {
  __increment__: number;
}

// ── §17 Response Format ──────────────────────────────────────────────────

/** Reuses the shared envelope — Database's success shape matches it exactly. */
export type DatabaseSuccessResponse<T> = ApiResponse<T>;

/** Database's error envelope nests `code`/`message` under `error`, unlike Auth's flat shape. */
export interface DatabaseErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}
