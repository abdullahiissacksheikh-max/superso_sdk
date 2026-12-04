import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { withDatabaseErrors } from './errors.js';
import { IBatchBuilder } from './interfaces.js';
import {
  DatabaseBatchOperation,
  DatabaseBatchResult,
  DatabaseBulkUpsertItem,
  MAX_BATCH_OPERATIONS,
} from './types.js';

/**
 * BatchBuilder implements docs/database.md §10 / §19.13 — `POST
 * /database/batch`. Accumulates up to `MAX_BATCH_OPERATIONS` (500,
 * per the docs) create/update/patch/delete operations, then submits them
 * all in a single request via `commit()`. Exposed at `superso.database.
 * batch()`.
 *
 * Per docs/database.md: request-level errors (400/401/403) abort the whole
 * batch before any operation runs; operation-level failures are reported
 * per-index in `DatabaseBatchResult.errors` while the batch itself still
 * returns success — `commit()` resolves normally either way, the caller
 * inspects `succeeded`/`failed`/`errors`.
 */
export class BatchBuilder implements IBatchBuilder {
  private readonly operations: DatabaseBatchOperation[] = [];

  constructor(private readonly client: HttpClient) {}

  /** Queues a `create` operation. Omit `docId` for a server-assigned ID. */
  create(collection: string, data: Record<string, unknown>, docId?: string): this {
    this.operations.push({ operation: 'create', collection, doc_id: docId, data });
    return this;
  }

  /** Queues an `update` operation (full replace of `data`, per docs/database.md §10 example). */
  update(collection: string, docId: string, data: Record<string, unknown>): this {
    this.operations.push({ operation: 'update', collection, doc_id: docId, data });
    return this;
  }

  /** Queues a `patch` operation (partial merge of `data`, supports the `__increment__` sentinel). */
  patch(collection: string, docId: string, data: Record<string, unknown>): this {
    this.operations.push({ operation: 'patch', collection, doc_id: docId, data });
    return this;
  }

  /** Queues a `delete` operation. */
  delete(collection: string, docId: string): this {
    this.operations.push({ operation: 'delete', collection, doc_id: docId });
    return this;
  }

  /** Number of operations currently queued. */
  size(): number {
    return this.operations.length;
  }

  /** `POST /database/batch` — submits every queued operation in a single request. */
  commit(): Promise<ApiResponse<DatabaseBatchResult>> {
    if (this.operations.length === 0) {
      throw new ValidationError('batch.commit() called with no queued operations.');
    }
    if (this.operations.length > MAX_BATCH_OPERATIONS) {
      throw new ValidationError(
        `batch.commit() called with ${this.operations.length} operations, exceeding the documented maximum of ${MAX_BATCH_OPERATIONS}.`
      );
    }
    return withDatabaseErrors(() =>
      this.client.post<DatabaseBatchResult>('/database/batch', { operations: this.operations })
    );
  }
}

/**
 * `POST /database/bulk` (docs/database.md §19.15) — mass upsert of up to
 * `MAX_BATCH_OPERATIONS` documents into a single collection in one request.
 * Distinct from `BatchBuilder.commit()`: bulk is single-collection only, has
 * no per-operation type (every item is a create/replace), and security
 * rules are checked once for the whole collection rather than per item —
 * it exists specifically for bulk-import workloads where that trade-off is
 * the point. Previously routed and documented on the backend
 * (`SDKBatchHandler.Bulk`) with no corresponding SDK method at all.
 */
export function bulkUpsert(
  client: HttpClient,
  collection: string,
  documents: DatabaseBulkUpsertItem[]
): Promise<ApiResponse<DatabaseBatchResult>> {
  if (documents.length === 0) {
    throw new ValidationError('bulkUpsert() called with an empty documents array.');
  }
  if (documents.length > MAX_BATCH_OPERATIONS) {
    throw new ValidationError(
      `bulkUpsert() called with ${documents.length} documents, exceeding the documented maximum of ${MAX_BATCH_OPERATIONS}.`
    );
  }
  return withDatabaseErrors(() =>
    client.post<DatabaseBatchResult>('/database/bulk', { collection, documents })
  );
}
