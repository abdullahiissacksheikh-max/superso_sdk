import { ValidationError } from '../errors/index.js';

/**
 * A pointer to a specific document, matching the documented `Reference`
 * data type (docs/database.md §8): stored as a `"collection/doc_id"` path
 * string. SuperDatabase does not enforce referential integrity — resolving
 * a reference is the application's responsibility — so this module only
 * provides the construct/parse helpers, not a fetch.
 */
export interface DatabaseDocumentReference {
  collection: string;
  docId: string;
  path: string;
}

/** Builds a `DatabaseDocumentReference` from a collection path and document ID. */
export function documentReference(collection: string, docId: string): DatabaseDocumentReference {
  return { collection, docId, path: `${collection}/${docId}` };
}

/** Parses a documented Reference path string (e.g. `"users/KdX7mNpQ9vRw2sTu"`) into its parts. */
export function parseDocumentReference(path: string): DatabaseDocumentReference {
  const idx = path.lastIndexOf('/');
  if (idx <= 0 || idx === path.length - 1) {
    throw new ValidationError(
      `Invalid document reference path: "${path}". Expected the documented "<collection>/<doc_id>" format.`
    );
  }
  return { collection: path.slice(0, idx), docId: path.slice(idx + 1), path };
}
