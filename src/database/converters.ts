import { DatabaseIncrement, DatabaseServerTimestamp, SERVER_TIMESTAMP } from './types.js';

/**
 * Converters for the special sentinel values documented in docs/database.md
 * §8 (Data Types — Type Notes). Applications write these sentinels into a
 * document's `data` object; the server replaces them with the real value at
 * write time. Mirrors Firestore's `FieldValue.serverTimestamp()` /
 * `FieldValue.increment()` (see docs/database.md §25 Migration Guide).
 */

/**
 * Sentinel that stamps a field with the server's current UTC time at write
 * time. Use as the value of any field inside `data` passed to
 * `documents.create()`, `.set()`, `.update()`, or `.patch()`.
 */
export function serverTimestamp(): DatabaseServerTimestamp {
  return SERVER_TIMESTAMP;
}

/**
 * Sentinel that atomically adds `n` to the current value of a numeric
 * field. Only takes effect inside a `PATCH`-based write
 * (`documents.update()`, `documents.patch()`, or a batch `update`/`patch`
 * operation) — docs/database.md §8 Atomic Increment Example.
 */
export function increment(n: number): DatabaseIncrement {
  return { __increment__: n };
}
