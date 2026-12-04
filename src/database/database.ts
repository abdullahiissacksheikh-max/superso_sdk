import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { SdkModule } from '../interfaces/index.js';
import { BatchBuilder, bulkUpsert } from './batch.js';
import { CollectionsModule } from './collections.js';
import { DocumentsModule } from './documents.js';
import { executeCount, executeExists, executeQuery, QueryBuilder } from './queries.js';
import {
  DatabaseBatchResult,
  DatabaseBulkUpsertItem,
  DatabaseCountResult,
  DatabaseExistsResult,
  DatabasePage,
  DatabaseDocument,
  DatabaseQuery,
} from './types.js';
import { WhereFilter } from './filters.js';

/**
 * DatabaseModule is the composition root for every endpoint documented in
 * docs/database.md. Every submodule receives only the shared HttpClient —
 * no submodule builds its own headers, base URL, or Authorization logic —
 * and developers never write a raw `/v1/database/...` URL themselves:
 *
 *   superso.database.collections.list()      superso.database.query(request)
 *   superso.database.collections.create()    superso.database.batch()
 *   superso.database.collections.get()       superso.database.count(collection)
 *   superso.database.collections.rename()    superso.database.bulkUpsert(collection, docs)
 *   superso.database.collections.delete()    superso.database.exists(collection, where?)
 *   superso.database.documents.create()
 *   superso.database.documents.set()
 *   superso.database.documents.update()
 *   superso.database.documents.patch()
 *   superso.database.documents.delete()
 *   superso.database.documents.get()
 *   superso.database.documents.exists()
 *   superso.database.documents.restore()
 *   superso.database.documents.list()
 *
 * Fluent per-collection queries use `collection()`:
 *
 *   superso.database.collection("users")
 *     .where("age", ">=", 18)
 *     .where("verified", "==", true)
 *     .orderBy("created_at", "desc")
 *     .limit(20)
 *     .offset(0)
 *     .get();
 */
export class DatabaseModule implements SdkModule {
  readonly collections: CollectionsModule;
  readonly documents: DocumentsModule;

  constructor(readonly client: HttpClient) {
    this.collections = new CollectionsModule(client);
    this.documents = new DocumentsModule(client);
  }

  /** Returns a fluent `QueryBuilder` scoped to `collection`. */
  collection(collection: string): QueryBuilder {
    return new QueryBuilder(this.client, collection);
  }

  /** `POST /database/query` — executes a raw, already-built query request. */
  query(request: DatabaseQuery): Promise<ApiResponse<DatabasePage<DatabaseDocument>>> {
    return executeQuery(this.client, request);
  }

  /** Returns a new `BatchBuilder` for queuing up to 500 write operations. */
  batch(): BatchBuilder {
    return new BatchBuilder(this.client);
  }

  /**
   * `POST /database/count` (docs/database.md §11 / §19.2 Count Query) —
   * returns the total matching document count without fetching the
   * documents themselves.
   */
  count(collection: string, where?: WhereFilter[]): Promise<ApiResponse<DatabaseCountResult>> {
    return executeCount(this.client, { collection, where });
  }

  /**
   * `POST /database/exists` "Mode 2" (docs/database.md §19.17) — does any
   * document matching `where` exist in `collection`? For a specific known
   * `doc_id`, use `documents.exists(collection, docId)` instead. Mirrors
   * `count()`'s flat `(collection, where?)` shape for symmetry — also
   * available fluently via `collection(...).where(...).exists()`.
   */
  exists(collection: string, where?: WhereFilter[]): Promise<ApiResponse<DatabaseExistsResult>> {
    return executeExists(this.client, { collection, where });
  }

  /**
   * `POST /database/bulk` (docs/database.md §19.15) — mass upsert of up to
   * 500 documents into a single collection in one request. See
   * batch.ts's `bulkUpsert()` for the endpoint's distinction from `batch()`.
   */
  bulkUpsert(collection: string, documents: DatabaseBulkUpsertItem[]): Promise<ApiResponse<DatabaseBatchResult>> {
    return bulkUpsert(this.client, collection, documents);
  }
}
