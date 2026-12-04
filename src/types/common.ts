/**
 * Shared generic types used by every module in the SDK. No module should
 * define its own copy of these — always import from `../types`.
 */

/** Standard Superso API response envelope. */
export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

/** Shape of an error body returned by the Superso API. */
export interface ApiError {
  success: false;
  message: string;
  error?: string;
}

/** Pagination metadata returned by list endpoints. */
export interface Pagination {
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

/** A paginated collection of items plus pagination metadata. */
export interface PaginatedResult<T> {
  items: T[];
  pagination: Pagination;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Per-request options accepted by the shared HttpClient. */
export interface RequestOptions {
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}
