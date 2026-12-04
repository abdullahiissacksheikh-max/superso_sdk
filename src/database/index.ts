/**
 * Barrel export for the Database module. `DatabaseModule` (from ./database)
 * is the only thing the rest of the SDK needs to import — the submodule
 * classes and types are re-exported so advanced consumers can reference
 * them directly (e.g. for typing a variable, or unit-testing a submodule
 * in isolation).
 */
export * from './database.js';
export * from './collections.js';
export * from './documents.js';
export * from './queries.js';
export * from './batch.js';
export * from './references.js';
export * from './converters.js';
export * from './filters.js';
export * from './pagination.js';
export * from './types.js';
export * from './interfaces.js';
export * from './errors.js';
