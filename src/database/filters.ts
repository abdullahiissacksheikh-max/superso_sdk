/**
 * Query filter primitives from docs/database.md §11 (Query System — Where
 * Operators). Defined once here and imported by both types.ts (the raw
 * `DatabaseQuery` wire request) and queries.ts (the fluent builder), so the
 * operator list exists in exactly one place.
 */

/**
 * Every `where` operator documented in docs/database.md §11 — kept in sync
 * with `model.QueryOperator` / `buildFilter` in the Go query engine
 * (backend/internal/modules/database/repository/query_repository.go).
 *
 * This list previously included `exists`, `is_null`, `regex`, and `prefix`,
 * and was missing `starts_with`/`ends_with` entirely — it was transcribed
 * from docs/database.md before that doc was corrected to match what the
 * query engine actually implements. Any of those four phantom operators
 * type-checked here but was rejected by the backend at request time with
 * `400 QUERY_OPERATOR_UNKNOWN`.
 *
 * `exists`, `not_exists`, `is_null`, `is_not_null`, and `matches_regex` are
 * for real this time — the query engine now implements all nine operators
 * below (added alongside `text_search`, `has_key`, `has_value`, and
 * `json_path`). Naming is intentionally different from the old phantom
 * entries (`matches_regex` not `regex`) so a caller can't confuse the two.
 * `exists`/`not_exists`/`is_null`/`is_not_null` don't use `value` at all —
 * the backend ignores whatever is sent for those four.
 */
export const WHERE_OPERATORS = [
  '==',
  '!=',
  '<',
  '<=',
  '>',
  '>=',
  'in',
  'not_in',
  'between',
  'contains',
  'starts_with',
  'ends_with',
  'array_contains',
  'array_contains_any',
  'exists',
  'not_exists',
  'is_null',
  'is_not_null',
  'matches_regex',
  'text_search',
  'has_key',
  'has_value',
  'json_path',
] as const;

export type WhereOperator = (typeof WHERE_OPERATORS)[number];

/**
 * A single filter condition. `value2` is only used by the `between`
 * operator (the upper bound — docs/database.md §11 example:
 * `{ "field": "age", "op": "between", "value": 18, "value2": 65 }`).
 */
export interface WhereFilter {
  field: string;
  op: WhereOperator;
  value?: unknown;
  value2?: unknown;
}

export type OrderByDirection = 'asc' | 'desc';

export interface OrderBy {
  field: string;
  direction: OrderByDirection;
}
