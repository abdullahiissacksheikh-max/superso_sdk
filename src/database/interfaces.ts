/**
 * Contracts for every Database submodule. Kept separate from types.ts
 * (wire data shapes) so index.ts and database.ts can compose the module
 * without reaching into implementation details.
 */

import { ApiResponse } from '../types/index.js';
import {
  CreateCollectionRequest,
  DatabaseBatchResult,
  DatabaseCollection,
  DatabaseCountResult,
  DatabaseDocument,
  DatabaseExistsResult,
  DatabasePage,
  DatabaseQuery,
  ListDocumentsQuery,
} from './types.js';

/** §19.1–19.4, §19.19 Collections — administrative collection lifecycle. */
export interface ICollectionsModule {
  list(parentPath?: string): Promise<ApiResponse<DatabaseCollection[]>>;
  create(body: CreateCollectionRequest): Promise<ApiResponse<DatabaseCollection>>;
  get(path: string): Promise<ApiResponse<DatabaseCollection>>;
  /** `PATCH /database/collections/:collection` — renames the collection's display name (docs/database.md §19.19). */
  rename(path: string, newName: string): Promise<ApiResponse<DatabaseCollection>>;
  delete(path: string): Promise<ApiResponse<null>>;
}

/** §19.5–19.11 Documents. */
export interface IDocumentsModule {
  create(
    collection: string,
    data: Record<string, unknown>,
    docId?: string
  ): Promise<ApiResponse<DatabaseDocument>>;
  set(collection: string, docId: string, data: Record<string, unknown>): Promise<ApiResponse<DatabaseDocument>>;
  update(collection: string, docId: string, data: Record<string, unknown>): Promise<ApiResponse<DatabaseDocument>>;
  patch(collection: string, docId: string, data: Record<string, unknown>): Promise<ApiResponse<DatabaseDocument>>;
  delete(collection: string, docId: string): Promise<ApiResponse<null>>;
  get(collection: string, docId: string): Promise<ApiResponse<DatabaseDocument>>;
  exists(collection: string, docId: string): Promise<boolean>;
  list(collection: string, query?: ListDocumentsQuery): Promise<ApiResponse<DatabasePage<DatabaseDocument>>>;
  /** `POST /database/collections/:collection/documents/:docId/restore` — un-deletes a soft-deleted document. */
  restore(collection: string, docId: string): Promise<ApiResponse<DatabaseDocument>>;
}

/** §11 Query System — fluent builder contract. */
export interface IQueryBuilder {
  where(field: string, op: string, value?: unknown, value2?: unknown): IQueryBuilder;
  orderBy(field: string, direction?: 'asc' | 'desc'): IQueryBuilder;
  limit(n: number): IQueryBuilder;
  offset(n: number): IQueryBuilder;
  select(fields: string[]): IQueryBuilder;
  startAfter(docId: string): IQueryBuilder;
  startAt(docId: string): IQueryBuilder;
  distinct(field: string): IQueryBuilder;
  /** Opts this query into a real Postgres EXPLAIN — see `QueryBuilder.explain()`. */
  explain(): IQueryBuilder;
  get(): Promise<ApiResponse<DatabasePage<DatabaseDocument>>>;
  count(): Promise<ApiResponse<DatabaseCountResult>>;
  /** `POST /database/exists` "Mode 2" — does any document match the accumulated filters? */
  exists(): Promise<ApiResponse<DatabaseExistsResult>>;
  toQuery(): DatabaseQuery;
}

/** §10 Batch Operations — builder contract. */
export interface IBatchBuilder {
  create(collection: string, data: Record<string, unknown>, docId?: string): IBatchBuilder;
  update(collection: string, docId: string, data: Record<string, unknown>): IBatchBuilder;
  patch(collection: string, docId: string, data: Record<string, unknown>): IBatchBuilder;
  delete(collection: string, docId: string): IBatchBuilder;
  commit(): Promise<ApiResponse<DatabaseBatchResult>>;
}
