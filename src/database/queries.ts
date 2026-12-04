import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { withDatabaseErrors } from './errors.js';
import { OrderByDirection, WhereOperator } from './filters.js';
import { IQueryBuilder } from './interfaces.js';
import { toPage } from './pagination.js';
import { DatabaseCountResult, DatabaseDocument, DatabaseExistsResult, DatabasePage, DatabaseQuery, DatabaseQueryResult } from './types.js';

/**
 * Executes `POST /database/query` (docs/database.md §11 / §19.12). This is
 * the single call site every query path routes through — `DatabaseModule.
 * query()` and `QueryBuilder.get()` both call this function rather than
 * each building their own request.
 */
export function executeQuery(client: HttpClient, query: DatabaseQuery): Promise<ApiResponse<DatabasePage<DatabaseDocument>>> {
  return withDatabaseErrors(async () => {
    const res = await client.post<DatabaseQueryResult>('/database/query', query);
    return { ...res, data: toPage(res.data) };
  });
}

/**
 * Executes `POST /database/count` (docs/database.md §19.2's dedicated
 * count endpoint, distinct from `/query`). Previously this sent `POST
 * /database/query` with `count: true` instead — the backend's `Count`
 * handler forces the same flag internally, so both produced identical
 * results, but the dedicated endpoint is what's documented, doesn't require
 * building a full query body just to ask "how many", and is where the
 * backend's `/count`-specific response shape (`count`, `total`,
 * `collection`, `execution_ms`) actually comes from.
 *
 * Previously the resolved value here discarded everything except `count`
 * even though the backend always sends `total`/`collection`/`execution_ms`
 * too (and docs/database.md's own §19.16 example shows all four fields) —
 * now the full response is returned.
 */
export function executeCount(
  client: HttpClient,
  query: Omit<DatabaseQuery, 'count'>
): Promise<ApiResponse<DatabaseCountResult>> {
  return withDatabaseErrors(async () => {
    const res = await client.post<DatabaseCountResult>('/database/count', query);
    return res;
  });
}

/**
 * Executes `POST /database/exists` in its query-based "Mode 2" (checking
 * whether any document matches a `where` clause, as opposed to
 * `documents.exists(collection, docId)`'s "Mode 1" doc-ID lookup — see
 * `sdk_query_handler.go`'s `Exists` handler and docs/database.md §19.17).
 * The backend forces `count: true, limit: 1` internally regardless of what
 * the query specifies, so this mirrors that here rather than sending a
 * larger request than necessary.
 */
export function executeExists(
  client: HttpClient,
  query: Omit<DatabaseQuery, 'count'>
): Promise<ApiResponse<DatabaseExistsResult>> {
  return withDatabaseErrors(async () => {
    const res = await client.post<DatabaseExistsResult>('/database/exists', { ...query, limit: 1 });
    return res;
  });
}

/**
 * Fluent query builder scoped to a single collection:
 *
 * ```ts
 * db.collection("users")
 *   .where("age", ">=", 18)
 *   .where("verified", "==", true)
 *   .orderBy("created_at", "desc")
 *   .limit(20)
 *   .offset(0)
 *   .get();
 * ```
 *
 * Every terminal method (`get()`, `count()`) delegates to `executeQuery`/
 * `executeCount` above — the builder never issues its own HTTP request.
 */
export class QueryBuilder implements IQueryBuilder {
  private readonly query: DatabaseQuery;

  constructor(private readonly client: HttpClient, collection: string) {
    this.query = { collection };
  }

  where(field: string, op: WhereOperator, value?: unknown, value2?: unknown): this {
    const filters = this.query.where ?? (this.query.where = []);
    filters.push(value2 === undefined ? { field, op, value } : { field, op, value, value2 });
    return this;
  }

  orderBy(field: string, direction: OrderByDirection = 'asc'): this {
    const orderBy = this.query.order_by ?? (this.query.order_by = []);
    orderBy.push({ field, direction });
    return this;
  }

  limit(n: number): this {
    this.query.limit = n;
    return this;
  }

  offset(n: number): this {
    this.query.offset = n;
    return this;
  }

  select(fields: string[]): this {
    this.query.select = fields;
    return this;
  }

  startAfter(docId: string): this {
    this.query.start_after = docId;
    return this;
  }

  startAt(docId: string): this {
    this.query.start_at = docId;
    return this;
  }

  distinct(field: string): this {
    this.query.distinct = field;
    return this;
  }

  /**
   * Opts this query into a real Postgres `EXPLAIN (ANALYZE, FORMAT JSON)`
   * run — the resolved `get()` page's `.explain` field will carry the plan
   * diagnostics (docs/database.md's Query Explain section). Adds one extra
   * database round trip; only call this when actually diagnosing a query.
   */
  explain(): this {
    this.query.explain = true;
    return this;
  }

  /** Returns the raw `DatabaseQuery` request body this builder has accumulated. */
  toQuery(): DatabaseQuery {
    return { ...this.query };
  }

  get(): Promise<ApiResponse<DatabasePage<DatabaseDocument>>> {
    return executeQuery(this.client, this.query);
  }

  count(): Promise<ApiResponse<DatabaseCountResult>> {
    return executeCount(this.client, this.query);
  }

  /**
   * Checks whether any document matches the accumulated `where`/filters —
   * `POST /database/exists` "Mode 2". For a specific known `doc_id`, use
   * `documents.exists(collection, docId)` instead (cheaper — no query
   * planning, just a direct row lookup).
   */
  exists(): Promise<ApiResponse<DatabaseExistsResult>> {
    return executeExists(this.client, this.query);
  }
}
