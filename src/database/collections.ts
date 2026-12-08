import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { withDatabaseErrors } from './errors.js';
import { ICollectionsModule } from './interfaces.js';
import { CreateCollectionRequest, DatabaseCollection } from './types.js';

/**
 * CollectionsModule implements docs/database.md §19.1–19.4 — administrative
 * collection lifecycle. Collections are also created implicitly on first
 * document insert; this module is for explicit management (listing,
 * explicit creation, metadata lookup, deletion). Exposed at
 * `superso.database.collections`. Every request routes through the shared
 * HttpClient and is translated through `withDatabaseErrors`.
 */
export class CollectionsModule implements ICollectionsModule {
  constructor(private readonly client: HttpClient) {}

  /**
   * `GET /database/collections` — lists top-level collections, or the
   * subcollections of `parentPath` when provided.
   */
  list(parentPath?: string): Promise<ApiResponse<DatabaseCollection[]>> {
    return withDatabaseErrors(() =>
      this.client.get<DatabaseCollection[]>('/database/collections', {
        query: parentPath ? { parent_path: parentPath } : undefined,
      })
    );
  }

  /**
   * `POST /database/collections` — explicitly creates a collection. Supports
   * subcollections via `parent_path` (docs/database.md §6).
   */
  create(body: CreateCollectionRequest): Promise<ApiResponse<DatabaseCollection>> {
    return withDatabaseErrors(() => this.client.post<DatabaseCollection>('/database/collections', body));
  }

  /** `GET /database/collections/:collection` */
  get(path: string): Promise<ApiResponse<DatabaseCollection>> {
    return withDatabaseErrors(() => this.client.get<DatabaseCollection>(`/database/collections/${encodeSegment(path)}`));
  }

  /**
   * `PATCH /database/collections/:collection` — renames the collection's
   * display name (docs/database.md §19.19; confirmed against
   * `SDKCollectionHandler.UpdateCollection` in `sdk_collection_handler.go`,
   * which was routed and documented but had no corresponding SDK method
   * until now).
   */
  rename(path: string, newName: string): Promise<ApiResponse<DatabaseCollection>> {
    return withDatabaseErrors(() =>
      this.client.patch<DatabaseCollection>(`/database/collections/${encodeSegment(path)}`, { new_name: newName })
    );
  }

  /** `DELETE /database/collections/:collection` — deletes the collection and all of its documents. */
  delete(path: string): Promise<ApiResponse<null>> {
    return withDatabaseErrors(() => this.client.delete<null>(`/database/collections/${encodeSegment(path)}`));
  }
}
