import { DatabaseDocument, DatabasePage, DatabaseQueryResult } from './types.js';

/**
 * Shared pagination conversion, used by both documents.ts (`list()`) and
 * queries.ts (`executeQuery()`) so the raw `{documents, total, has_more,
 * next_cursor}` response shape (docs/database.md §17 Paginated Response) is
 * normalized into `DatabasePage<T>` in exactly one place.
 */

/** Shape shared by the list-documents and execute-query success payloads. */
export interface RawDocumentListResult<T = Record<string, unknown>> {
  documents: DatabaseDocument<T>[];
  total: number;
  has_more: boolean;
  next_cursor?: string | null;
}

export function toPage<T = Record<string, unknown>>(
  raw: RawDocumentListResult<T> | DatabaseQueryResult<T>
): DatabasePage<DatabaseDocument<T>> {
  const explain = 'explain' in raw ? raw.explain : undefined;
  return {
    items: raw.documents,
    total: raw.total,
    hasMore: raw.has_more,
    nextCursor: raw.next_cursor ?? null,
    ...(explain ? { explain } : {}),
  };
}
