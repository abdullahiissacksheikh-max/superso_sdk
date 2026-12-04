/**
 * Multipart `FormData` construction for `storage.file.upload()`. This is the
 * ONLY place the Storage module builds a `FormData` body — file.ts and
 * upload.ts both go through `buildUploadFormData()` rather than
 * constructing one themselves, so the multipart field names and encoding
 * rules documented in docs/storage.md ("Upload file" / "Multipart Upload
 * Requirements") exist in exactly one place.
 *
 * Both browsers and modern Node (18+, via `undici`) expose global `FormData`
 * and `Blob`, so no runtime-specific import (and no extra dependency, e.g.
 * the `form-data` package) is required — matching the same "assume global
 * fetch-family primitives" convention already used by the Realtime module's
 * global `WebSocket` usage.
 */

import { ValidationError } from '../errors/index.js';
import { UploadFileOptions } from './requests.js';

/**
 * The set of inputs `storage.file.upload()` accepts for the file itself.
 * Browsers pass a `File` (from an `<input>` or drag-drop) or a `Blob`.
 * Node callers pass a `Blob` (`new Blob([buffer])` — supported natively
 * since Node 18) or a raw `ArrayBuffer`/`Uint8Array` (e.g. from `fs.readFile`).
 */
export type UploadableFile = File | Blob | ArrayBuffer | Uint8Array;

/** `true` when running in a browser (a `window` with a `document` is present); `false` in Node or other non-browser runtimes. */
export function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.document !== 'undefined';
}

/**
 * Builds the exact `FormData` documented for `POST /v1/storage/files/upload`
 * (docs/storage.md "Upload file" table: `file`, `bucket_id`, `path`,
 * `visibility`, `metadata`, `tags`). `metadata` is JSON-encoded and `tags`
 * comma-joined, matching the documented wire format exactly — developers
 * never build this `FormData` themselves.
 */
export function buildUploadFormData(file: UploadableFile, options: UploadFileOptions): FormData {
  const formData = new FormData();

  formData.append('file', toBlobPart(file, options.filename), resolveFilename(file, options.filename));
  formData.append('bucket_id', options.bucketId);

  if (options.path !== undefined) {
    formData.append('path', options.path);
  }
  if (options.visibility !== undefined) {
    formData.append('visibility', options.visibility);
  }
  if (options.metadata !== undefined) {
    formData.append('metadata', JSON.stringify(options.metadata));
  }
  if (options.tags !== undefined && options.tags.length > 0) {
    formData.append('tags', options.tags.join(','));
  }

  return formData;
}

/** Wraps a raw `ArrayBuffer`/`Uint8Array` into a `Blob` so `FormData.append()` can accept it as a file part; passes `File`/`Blob` through untouched. */
function toBlobPart(file: UploadableFile, filename?: string): Blob {
  if (file instanceof Blob) {
    return file;
  }
  if (file instanceof ArrayBuffer || ArrayBuffer.isView(file)) {
    if (!filename) {
      throw new ValidationError('"filename" is required when "file" is a raw ArrayBuffer/Uint8Array (it has no inherent name).');
    }
    // TS's DOM lib types `Blob`'s constructor as accepting only a plain
    // `ArrayBuffer` (not the generic `ArrayBufferLike`/`SharedArrayBuffer`
    // union a typed-array's `.buffer` can widen to), even though every
    // runtime (browser and Node 18+) accepts an `ArrayBufferView` here at
    // runtime. Cast through `unknown` rather than relaxing the exported
    // `UploadableFile` type.
    return new Blob([file as unknown as ArrayBuffer]);
  }
  throw new ValidationError('"file" must be a File, Blob, ArrayBuffer, or Uint8Array.');
}

/** Resolves the filename `FormData.append('file', blob, filename)` uses — a `File`'s own `.name`, or the caller-supplied override. */
function resolveFilename(file: UploadableFile, filenameOverride?: string): string | undefined {
  if (filenameOverride) {
    return filenameOverride;
  }
  if (typeof File !== 'undefined' && file instanceof File) {
    return file.name;
  }
  return undefined;
}
