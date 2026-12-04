/**
 * Client-side request validation for the Storage module. These checks
 * mirror documented required fields exactly (docs/storage.md "Buckets" /
 * "Upload file" / "Chunked Uploads") so obviously-invalid requests fail
 * fast with a clear `ValidationError` instead of a round-trip to the server.
 */

import { ValidationError } from '../errors/index.js';
import { CreateBucketRequest, InitiateUploadRequest, UploadFileOptions } from './requests.js';

const VISIBILITIES = ['public', 'private'] as const;
const PROVIDERS = ['cloudinary', 's3', 'local'] as const;

/** Validates a `POST /v1/storage/buckets` request body (docs/storage.md "Buckets" — Create bucket). */
export function validateCreateBucketRequest(request: CreateBucketRequest): void {
  if (!request.name) {
    throw new ValidationError('"name" is required.');
  }
  if (!request.provider) {
    throw new ValidationError('"provider" is required.');
  }
  if (!(PROVIDERS as readonly string[]).includes(request.provider)) {
    throw new ValidationError(`"provider" must be one of: ${PROVIDERS.join(', ')}. Received "${request.provider}".`);
  }
  if (request.visibility && !(VISIBILITIES as readonly string[]).includes(request.visibility)) {
    throw new ValidationError(`"visibility" must be one of: ${VISIBILITIES.join(', ')}. Received "${request.visibility}".`);
  }
  // `quota_bytes` intentionally has no lower-bound check here: `null`, `0`, and
  // negative values are all documented to normalize to Unlimited server-side —
  // see docs/storage.md "Quota — Unlimited and Limited Buckets".
}

/** Validates a `storage.file.upload()` call before building multipart form data (docs/storage.md "Upload file"). */
export function validateUploadFileOptions(options: UploadFileOptions): void {
  if (!options.bucketId) {
    throw new ValidationError('"bucketId" is required.');
  }
  if (options.visibility && !(VISIBILITIES as readonly string[]).includes(options.visibility)) {
    throw new ValidationError(`"visibility" must be one of: ${VISIBILITIES.join(', ')}. Received "${options.visibility}".`);
  }
}

/** Validates a `POST /v1/storage/uploads` request body (docs/storage.md "Chunked Uploads" — Initiate). */
export function validateInitiateUploadRequest(request: InitiateUploadRequest): void {
  if (!request.bucket_id) {
    throw new ValidationError('"bucket_id" is required.');
  }
  if (!request.file_name) {
    throw new ValidationError('"file_name" is required.');
  }
  if (!request.mime_type) {
    throw new ValidationError('"mime_type" is required.');
  }
  if (!request.total_size || request.total_size <= 0) {
    throw new ValidationError('"total_size" must be a positive number.');
  }
  if (!request.chunk_size || request.chunk_size <= 0) {
    throw new ValidationError('"chunk_size" must be a positive number.');
  }
}
