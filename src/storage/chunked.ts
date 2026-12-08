import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { UploadError, withStorageErrors } from './errors.js';
import { IChunkedUploadModule } from './interfaces.js';
import { InitiateUploadRequest } from './requests.js';
import { UploadSession } from './types.js';
import { validateInitiateUploadRequest } from './validators.js';

/**
 * ChunkedUploadModule implements the chunked/resumable upload session
 * endpoints documented in docs/storage.md ("Chunked Uploads" / "SDK API" —
 * Chunked uploads), for files over 100 MB. Exposed at `superso.storage.uploads`.
 *
 * Only `create()` (initiate) and `status()` (poll) are implemented:
 * `POST /v1/storage/uploads` and `GET /v1/storage/uploads/:uploadId` are the
 * only two chunked-upload routes registered under the `X-API-Key` SDK API
 * (`backend/internal/modules/storage/sdk/routes/sdk_storage_routes.go`).
 * Neither `resume()` nor `cancel()` nor the actual per-chunk transport is
 * documented anywhere in docs/storage.md — not even under the Admin
 * Dashboard API — so no methods are exposed for them here rather than
 * fabricating an undocumented contract.
 */
export class ChunkedUploadModule implements IChunkedUploadModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/storage/uploads` (write scope) — docs/storage.md "Chunked Uploads" — Initiate. */
  create(request: InitiateUploadRequest): Promise<ApiResponse<UploadSession>> {
    validateInitiateUploadRequest(request);
    return withStorageErrors(
      () => this.client.post<UploadSession>('/storage/uploads', request),
      UploadError
    );
  }

  /** `GET /v1/storage/uploads/:uploadId` (read scope) — docs/storage.md "Chunked Uploads" — get session status. */
  status(uploadId: string): Promise<ApiResponse<UploadSession>> {
    return withStorageErrors(
      () => this.client.get<UploadSession>(`/storage/uploads/${encodeSegment(uploadId)}`),
      UploadError
    );
  }
}
