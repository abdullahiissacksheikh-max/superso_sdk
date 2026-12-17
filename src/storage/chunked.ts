import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { UploadError, withStorageErrors } from './errors.js';
import { IResumableUploadModule } from './interfaces.js';
import { InitiateUploadRequest } from './requests.js';
import { UploadSession } from './types.js';
import { validateInitiateUploadRequest } from './validators.js';

/** Send sequential zero-based parts using the server-selected chunk_size.
 * Resume from status().data.uploaded_chunks. Repeating the same part is safe. */
export class ChunkedUploadModule implements IResumableUploadModule {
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

  putPart(uploadId: string, index: number, bytes: Uint8Array): Promise<ApiResponse<UploadSession>> {
    if (!Number.isSafeInteger(index) || index < 0 || !bytes.length || bytes.length > 2097152) {
      throw new RangeError('Invalid upload part');
    }
    let data = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      data += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    return withStorageErrors(
      () => this.client.put<UploadSession>(`/storage/uploads/${encodeSegment(uploadId)}/parts/${encodeSegment(String(index))}`, { data: btoa(data) }),
      UploadError
    );
  }

  complete(uploadId: string): Promise<ApiResponse<UploadSession>> {
    return withStorageErrors(
      () => this.client.post<UploadSession>(`/storage/uploads/${encodeSegment(uploadId)}/complete`),
      UploadError
    );
  }

  abort(uploadId: string): Promise<ApiResponse<UploadSession>> {
    return withStorageErrors(
      () => this.client.delete<UploadSession>(`/storage/uploads/${encodeSegment(uploadId)}`),
      UploadError
    );
  }
}
